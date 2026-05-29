// supabase/functions/stripe-webhook/index.ts
// Edge Function Supabase — Reçoit et traite les webhooks Stripe (sans SDK Stripe)
// Deploy: supabase functions deploy stripe-webhook

import { serve } from "std/http/server.ts";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")! // Service role pour contourner RLS
);

const COMMISSION_RATE = 0.17;

const STRIPE_WEBHOOK_SECRET = Deno.env.get("STRIPE_WEBHOOK_SECRET") || "";
const DISABLE_STRIPE_SIGNATURE = (Deno.env.get("DISABLE_STRIPE_SIGNATURE") || "").toLowerCase() === "true";

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.substr(i * 2, 2), 16);
  }
  return out;
}

async function computeStripeSignature(params: { secret: string; payload: string; timestamp: string; }): Promise<string> {
  const { secret, payload, timestamp } = params;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signedPayload = `${timestamp}.${payload}`;
  const sigBuf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(signedPayload));
  const sig = new Uint8Array(sigBuf);
  return Array.from(sig).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function parseStripeSignatureHeader(headerValue: string): { timestamp?: string; v1: string[] } {
  const parts = headerValue.split(",");
  const map: Record<string, string[]> = {};
  for (const p of parts) {
    const [k, v] = p.split("=");
    if (!k || !v) continue;
    (map[k] ||= []).push(v);
  }
  return { timestamp: map.t?.[0], v1: map.v1 || [] };
}


serve(async (req: Request) => {
  const bodyText = await req.text();

  // 0) Vérification de signature Stripe (désactivable en dev)
  if (!DISABLE_STRIPE_SIGNATURE) {
    if (!STRIPE_WEBHOOK_SECRET) {
      console.error("STRIPE_WEBHOOK_SECRET manquant — impossible de vérifier la signature");
      return new Response("Webhook misconfigured", { status: 500 });
    }

    const sigHeader = req.headers.get("stripe-signature") || req.headers.get("Stripe-Signature");
    if (!sigHeader) {
      return new Response("Missing Stripe-Signature", { status: 401 });
    }

    const parsed = parseStripeSignatureHeader(sigHeader);
    if (!parsed.timestamp || parsed.v1.length === 0) {
      return new Response("Invalid Stripe-Signature", { status: 401 });
    }

    const expectedHex = await computeStripeSignature({
      secret: STRIPE_WEBHOOK_SECRET,
      payload: bodyText,
      timestamp: parsed.timestamp,
    });

    const expectedBytes = hexToBytes(expectedHex);
    const matchSig = parsed.v1.some((sigHex) => {
      const providedBytes = hexToBytes(sigHex);
      return timingSafeEqual(providedBytes, expectedBytes);
    });

    if (!matchSig) {
      return new Response("Invalid signature", { status: 401 });
    }
  }


  // 1. Parse brut de l'événement Stripe (mode dev/test, sans vérif cryptographique)
  let event: any;
  try {
    event = JSON.parse(bodyText);
  } catch (err) {
    console.error("Payload webhook non JSON:", err);
    return new Response("Bad payload", { status: 400 });
  }

  // 2. Idempotence : vérifier si l'événement est déjà traité
  const { data: existing } = await supabase
    .from("stripe_events")
    .select("id")
    .eq("id", event.id)
    .single();

  if (existing) {
    console.log(`Event ${event.id} déjà traité — skip`);
    return new Response("OK", { status: 200 });
  }

  // 3. Enregistrer l'événement brut
  await supabase.from("stripe_events").insert({
    id: event.id,
    type: event.type,
    data: event.data,
  });

  try {
    switch (event.type) {
      case "payment_intent.succeeded": {
        const pi = event.data.object;
        const orderId = pi.metadata?.order_id;
        const missionId = pi.metadata?.mission_id;

        if (orderId) {
          await supabase
            .from("orders")
            .update({
              payment_status: "released",
              status: "accepted",
              stripe_payment_intent_id: pi.id,
            })
            .eq("id", orderId);

          await createNotification(
            pi.metadata?.supplier_id,
            "new_order",
            "Nouvelle commande reçue",
            `Une commande de ${formatAmount(pi.amount)} vient d'être confirmée.`,
            { order_id: orderId }
          );
        }

        if (missionId) {
          await supabase
            .from("missions")
            .update({
              payment_status: "released",
              status: "in_progress",
              started_at: new Date().toISOString(),
              stripe_payment_intent_id: pi.id,
            })
            .eq("id", missionId);
        }
        break;
      }

      case "payment_intent.payment_failed": {
        const pi = event.data.object;
        if (pi.metadata?.order_id) {
          await supabase
            .from("orders")
            .update({
              payment_status: "pending",
              status: "cancelled",
            })
            .eq("id", pi.metadata.order_id);
        }
        break;
      }

      case "account.updated": {
        const account = event.data.object;
        if (account.charges_enabled && account.payouts_enabled) {
          await supabase
            .from("profiles")
            .update({ stripe_onboarded: true })
            .eq("stripe_account_id", account.id);

          console.log(`Fournisseur ${account.id} maintenant opérationnel`);
        }
        break;
      }

      case "transfer.created": {
        // Option A: en mode "destination charges" (transfer_data.destination + application_fee),
        // il n'y a pas de libération marketplace via transfers manuels.
        console.log(`transfer.created ignoré: ${event.data.object?.id}`);
        break;
      }

      case "charge.dispute.created": {
        const dispute = event.data.object;
        const paymentIntentId = dispute.payment_intent;

        const { data: order } = await supabase
          .from("orders")
          .select("id, buyer_id, supplier_id")
          .eq("stripe_payment_intent_id", paymentIntentId)
          .single();

        if (order) {
          await supabase
            .from("orders")
            .update({
              status: "disputed",
              dispute_reason: dispute.reason,
            })
            .eq("id", order.id);

          for (const userId of [order.buyer_id, order.supplier_id]) {
            await createNotification(
              userId,
              "dispute_opened",
              "⚠️ Litige ouvert",
              `Un litige a été ouvert sur votre commande. Notre équipe vous contactera sous 24h.`,
              { order_id: order.id }
            );
          }
        }
        break;
      }

      default:
        console.log(`Événement Stripe ignoré: ${event.type}`);
    }

    // 5. Marquer comme traité
    await supabase
      .from("stripe_events")
      .update({ processed: true })
      .eq("id", event.id);

    return new Response("OK", { status: 200 });
  } catch (err) {
    console.error(`Erreur traitement ${event.type}:`, err);
    return new Response("Erreur interne", { status: 500 });
  }
});

async function createNotification(
  userId: string,
  type: string,
  title: string,
  body: string,
  data: Record<string, unknown> = {}
) {
  if (!userId) return;
  await supabase.from("notifications").insert({
    user_id: userId,
    type,
    title,
    body,
    data,
  });
}

function formatAmount(cents: number): string {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
  }).format(cents / 100);
}
