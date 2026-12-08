// supabase/functions/stripe-webhook/index.ts
// Edge Function Supabase — Reçoit et traite les webhooks Stripe (sans SDK Stripe)
// Deploy: supabase functions deploy stripe-webhook

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")! // Service role pour contourner RLS
);

const COMMISSION_RATE = 0.17;

const STRIPE_WEBHOOK_SECRET = Deno.env.get("STRIPE_WEBHOOK_SECRET") || "";
const INSECURE_WEBHOOKS_REQUESTED = (Deno.env.get("DISABLE_STRIPE_SIGNATURE") || "").toLowerCase() === "true";
const IS_PRODUCTION = ["production", "live"].includes(
  (Deno.env.get("NODE_ENV") || Deno.env.get("ENVIRONMENT") || "").toLowerCase(),
);
// Fen�tre anti-rejeu Stripe (recommand�) : rejeter un webhook sign� mais trop ancien.
const STRIPE_SIGNATURE_TOLERANCE_SECONDS = Number(
  Deno.env.get("STRIPE_SIGNATURE_TOLERANCE_SECONDS") || "300"
);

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
  const requestId = req.headers.get("x-request-id") || crypto.randomUUID();
  const bodyText = await req.text();

  // 0) Vérification de signature Stripe (désactivable en dev)
  if (!INSECURE_WEBHOOKS_REQUESTED || IS_PRODUCTION) {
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

    // Anti-rejeu : un event tr�s ancien doit �tre rejet� m�me s'il est sign�.
    const ts = Number(parsed.timestamp);
    if (!Number.isFinite(ts)) {
      return new Response("Invalid Stripe-Signature timestamp", { status: 401 });
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - ts) > STRIPE_SIGNATURE_TOLERANCE_SECONDS) {
      return new Response("Webhook timestamp outside tolerance", { status: 401 });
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
    console.error(JSON.stringify({ event: "stripe_webhook.invalid_payload", requestId, message: String(err) }));
    return new Response("Bad payload", { status: 400 });
  }
  if (
    typeof event?.id !== "string"
    || typeof event?.type !== "string"
    || !event?.data?.object
  ) {
    return new Response("Invalid Stripe event", { status: 400 });
  }

  console.log(JSON.stringify({
    event: "stripe_webhook.received",
    requestId,
    stripeEventId: event.id,
    stripeEventType: event.type,
  }));

  // 2. Réclamer atomiquement l'événement. Un échec reste rejouable après 5 minutes.
  const { data: claimed, error: claimError } = await supabase.rpc("claim_stripe_event", {
    p_event_id: event.id,
    p_event_type: event.type,
    p_event_data: event.data,
  });
  if (claimError) throw claimError;
  if (!claimed) {
    console.log(JSON.stringify({
      event: "stripe_webhook.duplicate",
      requestId,
      stripeEventId: event.id,
    }));
    return new Response("OK", { status: 200 });
  }

  try {
    switch (event.type) {
      case "payment_intent.succeeded": {
        const pi = event.data.object;
        const orderId = pi.metadata?.order_id;
        const missionId = pi.metadata?.mission_id;

        if (orderId) {
          const { error: orderUpdateError } = await supabase
            .from("orders")
            .update({
              payment_status: "paid",
              status: "accepted",
              stripe_payment_intent_id: pi.id,
            })
            .eq("id", orderId);
          if (orderUpdateError) throw orderUpdateError;
          const { error: consumeError } = await supabase.rpc("consume_listing_stock", { p_order_id: orderId });
          if (consumeError) throw consumeError;

          await createNotification(
            pi.metadata?.supplier_id,
            "new_order",
            "Nouvelle commande reçue",
            `Une commande de ${formatAmount(pi.amount)} vient d'être confirmée.`,
            { order_id: orderId }
          );
        }

        if (missionId) {
          const { error: missionUpdateError } = await supabase
            .from("missions")
            .update({
              payment_status: "paid",
              status: "in_progress",
              started_at: new Date().toISOString(),
              stripe_payment_intent_id: pi.id,
            })
            .eq("id", missionId);
          if (missionUpdateError) throw missionUpdateError;
        }
        break;
      }

      case "payment_intent.payment_failed": {
        const pi = event.data.object;
        if (pi.metadata?.order_id) {
          const { error: orderUpdateError } = await supabase
            .from("orders")
            .update({
              payment_status: "pending",
              status: "cancelled",
            })
            .eq("id", pi.metadata.order_id);
          if (orderUpdateError) throw orderUpdateError;
          const { error: releaseError } = await supabase.rpc("release_listing_stock", { p_order_id: pi.metadata.order_id });
          if (releaseError) throw releaseError;
        }
        break;
      }

      case "account.updated": {
        const account = event.data.object;
        if (account.charges_enabled && account.payouts_enabled) {
          const { error: profileUpdateError } = await supabase
            .from("profiles")
            .update({ stripe_onboarded: true })
            .eq("stripe_account_id", account.id);
          if (profileUpdateError) throw profileUpdateError;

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

      case "refund.created":
      case "refund.updated": {
        const refund = event.data.object;
        const { error: reconciliationError } = await supabase
          .from("stripe_refund_reconciliations")
          .update({
            status: refund.status === "succeeded" ? "succeeded" : refund.status === "failed" ? "failed" : "pending",
            last_event_at: new Date().toISOString(),
            raw_event: refund,
          })
          .eq("stripe_refund_id", refund.id);
        if (reconciliationError) throw reconciliationError;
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
          const { error: disputeUpdateError } = await supabase
            .from("orders")
            .update({
              status: "disputed",
              dispute_reason: dispute.reason,
            })
            .eq("id", order.id);
          if (disputeUpdateError) throw disputeUpdateError;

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
            console.log(JSON.stringify({
              event: "stripe_webhook.ignored",
              requestId,
              stripeEventId: event.id,
              stripeEventType: event.type,
            }));
    }

    // 5. Marquer comme traité
    const { error: processedError } = await supabase
      .from("stripe_events")
      .update({
        processed: true,
        processed_at: new Date().toISOString(),
        processing_at: null,
        last_error: null,
      })
      .eq("id", event.id);
    if (processedError) throw processedError;

    console.log(JSON.stringify({
      event: "stripe_webhook.processed",
      requestId,
      stripeEventId: event.id,
      stripeEventType: event.type,
    }));
    return new Response("OK", { status: 200, headers: { "x-request-id": requestId } });
  } catch (err) {
    await supabase
      .from("stripe_events")
      .update({
        processed: false,
        processing_at: null,
        last_error: err instanceof Error ? err.message : String(err),
      })
      .eq("id", event.id);
    console.error(JSON.stringify({
      event: "stripe_webhook.failed",
      requestId,
      stripeEventId: event.id,
      stripeEventType: event.type,
      message: String(err),
    }));
    return new Response("Erreur interne", { status: 500, headers: { "x-request-id": requestId } });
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
  const { error } = await supabase.from("notifications").insert({
    user_id: userId,
    type,
    title,
    body,
    data,
  });
  if (error) throw error;
}

function formatAmount(cents: number): string {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
  }).format(cents / 100);
}
