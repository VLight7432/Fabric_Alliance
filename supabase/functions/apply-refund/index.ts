import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);
const stripeSecret = Deno.env.get("STRIPE_SECRET_KEY") || "";

serve(async (req) => {
  try {
    const token = req.headers.get("Authorization")?.replace("Bearer ", "");
    if (!token) return new Response("Non autorisé", { status: 401 });

    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) return new Response("Non autorisé", { status: 401 });
    if (!stripeSecret) return new Response("Stripe non configuré", { status: 503 });

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();
    if (profileError) throw profileError;
    if (profile.role !== "admin") return new Response("Réservé aux administrateurs", { status: 403 });

    const { adjustment_id: adjustmentId } = await req.json();
    if (!adjustmentId) return new Response("adjustment_id manquant", { status: 400 });

    const { data: adjustment, error: adjustmentError } = await supabase
      .from("order_adjustments")
      .select("id, order_id, kind, amount_cents, status, stripe_refund_id")
      .eq("id", adjustmentId)
      .single();
    if (adjustmentError || !adjustment) return new Response("Ajustement introuvable", { status: 404 });
    if (!["refund", "credit"].includes(adjustment.kind)) {
      return new Response("Cet ajustement n'est pas remboursable", { status: 400 });
    }
    if (adjustment.stripe_refund_id) {
      return new Response(JSON.stringify({
        success: true,
        duplicate: true,
        refund_id: adjustment.stripe_refund_id,
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (adjustment.status !== "approved") {
      return new Response("L'ajustement doit être approuvé", { status: 409 });
    }

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("id, gmv_cents, payment_status, stripe_payment_intent_id")
      .eq("id", adjustment.order_id)
      .single();
    if (orderError || !order) return new Response("Commande introuvable", { status: 404 });
    if (!order.stripe_payment_intent_id || !["paid", "disputed"].includes(order.payment_status)) {
      return new Response("Commande non remboursable", { status: 409 });
    }

    const params = new URLSearchParams({
      payment_intent: order.stripe_payment_intent_id,
      amount: String(adjustment.amount_cents),
    });
    const stripeResponse = await fetch("https://api.stripe.com/v1/refunds", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeSecret}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "Idempotency-Key": `industrialflex-adjustment-${adjustment.id}`,
      },
      body: params,
    });
    const stripePayload = await stripeResponse.json();
    if (!stripeResponse.ok) {
      console.error("apply-refund Stripe failure", stripePayload);
      return new Response(JSON.stringify({ error: "Stripe refund failed" }), {
        status: 502,
        headers: { "Content-Type": "application/json" },
      });
    }

    const { error: updateError } = await supabase
      .from("order_adjustments")
      .update({
        status: "applied",
        stripe_refund_id: stripePayload.id,
        decided_at: new Date().toISOString(),
      })
      .eq("id", adjustment.id)
      .eq("status", "approved");
    if (updateError) throw updateError;

    const { error: reconciliationError } = await supabase
      .from("stripe_refund_reconciliations")
      .upsert({
        adjustment_id: adjustment.id,
        order_id: order.id,
        stripe_refund_id: stripePayload.id,
        amount_cents: adjustment.amount_cents,
        status: stripePayload.status === "succeeded" ? "succeeded" : "pending",
        last_event_at: new Date().toISOString(),
        raw_event: stripePayload,
      }, { onConflict: "adjustment_id" });
    if (reconciliationError) throw reconciliationError;

    if (adjustment.amount_cents === order.gmv_cents) {
      const { error: orderUpdateError } = await supabase
        .from("orders")
        .update({ payment_status: "refunded" })
        .eq("id", order.id);
      if (orderUpdateError) throw orderUpdateError;
    }

    return new Response(JSON.stringify({
      success: true,
      refund_id: stripePayload.id,
      amount_cents: adjustment.amount_cents,
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  } catch (error) {
    console.error("apply-refund failed", error);
    return new Response(JSON.stringify({
      error: error instanceof Error ? error.message : String(error),
    }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
});
