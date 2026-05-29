// supabase/functions/release-payment/index.ts
// Déclenché manuellement (ou automatiquement J+7) pour libérer les fonds vers le fournisseur
// Deploy: supabase functions deploy release-payment

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@13.0.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, {
  apiVersion: "2023-10-16",
  httpClient: Stripe.createFetchHttpClient(),
});

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

const COMMISSION_RATE = 0.17;
const PLATFORM_ACCOUNT = Deno.env.get("STRIPE_PLATFORM_ACCOUNT_ID")!;

serve(async (req) => {
  const { order_id } = await req.json();

  if (!order_id) return new Response("order_id manquant", { status: 400 });

  // 1. Récupérer la commande
  const { data: order, error } = await supabase
    .from("orders")
    .select("*, supplier:supplier_id(stripe_account_id, stripe_onboarded)")
    .eq("id", order_id)
    .single();

  if (error || !order) return new Response("Commande introuvable", { status: 404 });
  if (order.payment_status !== "held") return new Response("Fonds non bloqués", { status: 400 });
  if (!order.supplier?.stripe_onboarded) return new Response("Compte fournisseur non activé", { status: 400 });

  // 2. Calculer les montants
  const grossAmount = order.gmv_cents;
  const commission   = Math.round(grossAmount * COMMISSION_RATE);
  const netToSupplier = grossAmount - commission;

  // 3. Transférer le montant net vers le compte Stripe Connect du fournisseur
  const transfer = await stripe.transfers.create({
    amount: netToSupplier,
    currency: "eur",
    destination: order.supplier.stripe_account_id,
    metadata: {
      order_id: order.id,
      order_ref: order.reference,
      commission_eur: (commission / 100).toFixed(2),
    },
  });

  // 4. Mettre à jour la commande
  await supabase.from("orders").update({
    stripe_transfer_id: transfer.id,
    payment_status: "released",
    status: "delivered",
    delivered_at: new Date().toISOString(),
  }).eq("id", order_id);

  // 5. Mettre à jour le GMV total du fournisseur
  await supabase.rpc("increment_supplier_gmv", {
    supplier_id: order.supplier_id,
    amount: order.gmv_cents,
  });

  // 6. Notifier le fournisseur
  await supabase.from("notifications").insert({
    user_id: order.supplier_id,
    type: "payment_released",
    title: "💸 Paiement viré",
    body: `${(netToSupplier / 100).toFixed(2)}€ ont été virés pour la commande ${order.reference}.`,
    data: { order_id, transfer_id: transfer.id },
  });

  return new Response(JSON.stringify({
    success: true,
    transfer_id: transfer.id,
    net_transferred_eur: netToSupplier / 100,
    commission_eur: commission / 100,
  }), { status: 200, headers: { "Content-Type": "application/json" } });
});
