// supabase/functions/release-payment/index.ts
// Option A (destination charges): les fonds sont routés vers le fournisseur au moment du paiement.
// Cette fonction ne "libère" donc rien côté Stripe; elle finalise seulement le workflow (livraison) et notifie.
// Deploy: supabase functions deploy release-payment

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

serve(async (req) => {
  try {
    const token = req.headers.get("Authorization")?.replace("Bearer ", "");
    const { data: { user }, error: authError } = await supabase.auth.getUser(token!);
    if (authError || !user) return new Response("Non autorisé", { status: 401 });

    const { order_id } = await req.json();

    if (!order_id) return new Response("order_id manquant", { status: 400 });

    const { data: order, error } = await supabase
      .from("orders")
      .select(
        "id, reference, status, payment_status, supplier_id, buyer_id, stripe_payment_intent_id, delivered_at"
      )
      .eq("id", order_id)
      .single();

    if (error || !order) return new Response("Commande introuvable", { status: 404 });
    if (order.buyer_id !== user.id) return new Response("Non autorisé", { status: 403 });

    if (!order.stripe_payment_intent_id || order.payment_status !== "paid") {
      return new Response("Paiement non confirmé", { status: 400 });
    }

    if (["delivered", "cancelled", "disputed"].includes(order.status)) {
      return new Response("Commande déjà finalisée", { status: 400 });
    }
    if (order.status !== "shipped") {
      return new Response("La commande doit être expédiée avant confirmation", { status: 400 });
    }

    const { error: orderUpdateError } = await supabase
      .from("orders")
      .update({
        status: "delivered",
        delivered_at: order.delivered_at || new Date().toISOString(),
      })
      .eq("id", order_id);
    if (orderUpdateError) throw orderUpdateError;

    const { error: invoiceUpdateError } = await supabase
      .from("invoices")
      .update({
        status: "paid",
        paid_at: new Date().toISOString(),
      })
      .eq("order_id", order_id)
      .eq("status", "issued");
    if (invoiceUpdateError) throw invoiceUpdateError;

    // Notifications (best-effort)
    await supabase.from("notifications").insert([
      {
        user_id: order.supplier_id,
        type: "order_delivered",
        title: "✅ Commande livrée",
        body: `La commande ${order.reference} a été marquée comme livrée.`,
        data: { order_id },
      },
      {
        user_id: order.buyer_id,
        type: "order_delivered",
        title: "✅ Livraison confirmée",
        body: `Merci ! La commande ${order.reference} a été confirmée comme livrée.`,
        data: { order_id },
      },
    ]);

    return new Response(JSON.stringify({ success: true, order_id, status: "delivered" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error(err);
    const message = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});
