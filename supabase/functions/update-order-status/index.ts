import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

const supplierTransitions: Record<string, string[]> = {
  pending: ["accepted"],
  accepted: ["in_production"],
  in_production: ["quality_control"],
  quality_control: ["shipped"],
};

const buyerTransitions: Record<string, string[]> = {
  pending: ["cancelled"],
  accepted: ["cancelled"],
  shipped: ["delivered", "disputed"],
  delivered: ["disputed"],
};

serve(async (req) => {
  try {
    const token = req.headers.get("Authorization")?.replace("Bearer ", "");
    if (!token) return new Response("Non autorisé", { status: 401 });

    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) return new Response("Non autorisé", { status: 401 });

    const { order_id: orderId, status } = await req.json();
    if (!orderId || !status) return new Response("Commande et statut requis", { status: 400 });

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("id, status, buyer_id, supplier_id, industrial_case_id")
      .eq("id", orderId)
      .single();

    if (orderError || !order) return new Response("Commande introuvable", { status: 404 });

    const isBuyer = order.buyer_id === user.id;
    const isSupplier = order.supplier_id === user.id;
    if (!isBuyer && !isSupplier) return new Response("Non autorisé", { status: 403 });

    const allowed = (isSupplier ? supplierTransitions : buyerTransitions)[order.status] || [];
    if (!allowed.includes(status)) {
      return new Response("Transition de commande invalide", { status: 409 });
    }

    if (status === "shipped" && order.industrial_case_id) {
      const { data: inspection, error: inspectionError } = await supabase
        .from("quality_inspections")
        .select("id")
        .eq("case_id", order.industrial_case_id)
        .eq("order_id", order.id)
        .eq("status", "approved")
        .not("approved_by", "is", null)
        .limit(1)
        .maybeSingle();

      if (inspectionError) throw inspectionError;
      if (!inspection) return new Response("Une approbation qualité est requise avant expédition", { status: 409 });
    }

    const { data: updated, error: updateError } = await supabase
      .from("orders")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", order.id)
      .select()
      .single();

    if (updateError) throw updateError;

    return new Response(JSON.stringify(updated), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("update-order-status failed", error);
    return new Response(JSON.stringify({
      error: error instanceof Error ? error.message : String(error),
    }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});
