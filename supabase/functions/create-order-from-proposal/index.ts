import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

serve(async (req) => {
  try {
    const token = req.headers.get("Authorization")?.replace("Bearer ", "");
    if (!token) return new Response("Non autorisé", { status: 401 });

    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) return new Response("Non autorisé", { status: 401 });

    const {
      case_id: caseId,
      case_proposal_id: proposalId,
      reference,
      quantity = 1,
      delivery_address: deliveryAddress = null,
    } = await req.json();

    if (!caseId || !proposalId || !reference) {
      return new Response("Dossier, proposition et référence requis", { status: 400 });
    }

    const { data: industrialCase, error: caseError } = await supabase
      .from("industrial_cases")
      .select("id, reference, buyer_id")
      .eq("id", caseId)
      .single();

    if (caseError || !industrialCase) return new Response("Dossier introuvable", { status: 404 });
    if (industrialCase.buyer_id !== user.id) return new Response("Seul l’acheteur du dossier peut créer la commande", { status: 403 });

    const { data: proposal, error: proposalError } = await supabase
      .from("case_proposals")
      .select("id, supplier_id, amount_cents, status")
      .eq("id", proposalId)
      .eq("case_id", caseId)
      .single();

    if (proposalError || !proposal) return new Response("Proposition introuvable", { status: 404 });
    if (proposal.status !== "accepted") return new Response("La proposition doit être acceptée avant création de commande", { status: 409 });

    const { data: existingOrder, error: existingOrderError } = await supabase
      .from("orders")
      .select("*")
      .eq("industrial_case_id", caseId)
      .maybeSingle();
    if (existingOrderError) throw existingOrderError;
    if (existingOrder) {
      if (existingOrder.case_proposal_id !== proposal.id) {
        return new Response("Une commande existe déjà pour ce dossier", { status: 409 });
      }
      return new Response(JSON.stringify(existingOrder), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const normalizedQuantity = Math.max(1, Number(quantity) || 1);
    const unitPriceCents = Math.round(Number(proposal.amount_cents) / normalizedQuantity);
    const gmvCents = Number(proposal.amount_cents);
    const commissionCents = Math.round(gmvCents * 0.17);

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .insert({
        reference,
        buyer_id: industrialCase.buyer_id,
        supplier_id: proposal.supplier_id,
        listing_id: null,
        quantity: normalizedQuantity,
        unit_price_cents: unitPriceCents,
        gmv_cents: gmvCents,
        commission_cents: commissionCents,
        net_cents: gmvCents - commissionCents,
        status: "accepted",
        notes: `Dossier ${industrialCase.reference}`,
        delivery_address: deliveryAddress,
        industrial_case_id: caseId,
        case_proposal_id: proposalId,
      })
      .select()
      .single();

    if (orderError) throw orderError;

    return new Response(JSON.stringify(order), {
      status: 201,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("create-order-from-proposal failed", error);
    return new Response(JSON.stringify({
      error: error instanceof Error ? error.message : String(error),
    }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});
