import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

serve(async (req) => {
  try {
    const token = req.headers.get("Authorization")?.replace("Bearer ", "");
    if (!token) return new Response("Non autorisé", { status: 401 });
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) return new Response("Non autorisé", { status: 401 });

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();
    if (profileError) throw profileError;
    if (profile.role !== "admin") return new Response("Réservé aux administrateurs", { status: 403 });

    const {
      order_id: orderId,
      outcome,
      refund_cents: refundCents = 0,
      penalty_cents: penaltyCents = 0,
      reason,
    } = await req.json();
    if (!orderId || !outcome || !reason?.trim()) {
      return new Response("Commande, décision et motif requis", { status: 400 });
    }

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("id, gmv_cents, status")
      .eq("id", orderId)
      .single();
    if (orderError || !order) return new Response("Commande introuvable", { status: 404 });
    if (order.status !== "disputed") return new Response("Commande non litigieuse", { status: 409 });
    if (refundCents < 0 || penaltyCents < 0 || refundCents + penaltyCents > order.gmv_cents) {
      return new Response("Montants supérieurs au GMV", { status: 400 });
    }
    if (outcome === "refund_full" && refundCents !== order.gmv_cents) {
      return new Response("Le remboursement total doit égaler le GMV", { status: 400 });
    }
    if (outcome === "refund_partial" && refundCents === 0) {
      return new Response("Le remboursement partiel doit être positif", { status: 400 });
    }

    const { data: resolution, error: resolutionError } = await supabase
      .from("dispute_resolutions")
      .insert({
        order_id: orderId,
        outcome,
        refund_cents: refundCents,
        penalty_cents: penaltyCents,
        reason: reason.trim(),
        decided_by: user.id,
      })
      .select()
      .single();
    if (resolutionError) throw resolutionError;

    const orderUpdate: Record<string, string> = {};
    if (refundCents === order.gmv_cents) orderUpdate.payment_status = "refunded";
    if (outcome === "reject") orderUpdate.status = "delivered";
    const { error: updateError } = await supabase
      .from("orders")
      .update(orderUpdate)
      .eq("id", orderId)
      .eq("status", "disputed");
    if (updateError) throw updateError;

    return new Response(JSON.stringify(resolution), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("resolve-dispute failed", error);
    return new Response(JSON.stringify({
      error: error instanceof Error ? error.message : String(error),
    }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
});
