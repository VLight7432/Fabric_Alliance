// supabase/functions/create-payment-intent/index.ts
// Crée un Payment Intent Stripe avec application_fee pour la commission Fabric'alliance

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

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    // Vérifier l'auth Supabase
    const token = req.headers.get("Authorization")?.replace("Bearer ", "");
    const { data: { user }, error: authError } = await supabase.auth.getUser(token!);
    if (authError || !user) return new Response("Non autorisé", { status: 401, headers: corsHeaders });

    const { listing_id, quantity, delivery_address } = await req.json();
    if (typeof listing_id !== "string" || !Number.isInteger(quantity) || quantity < 1 || quantity > 10_000) {
      return new Response("Commande invalide", { status: 400, headers: corsHeaders });
    }

    const { data: listing, error: listingError } = await supabase
      .from("listings")
      .select("id, supplier_id, price_cents, stock")
      .eq("id", listing_id)
      .eq("status", "active")
      .single();

    if (listingError || !listing) {
      return new Response("Produit indisponible", { status: 404, headers: corsHeaders });
    }
    if (listing.supplier_id === user.id) {
      return new Response("Vous ne pouvez pas commander votre propre annonce", { status: 400, headers: corsHeaders });
    }
    if (!Number.isInteger(listing.price_cents) || listing.price_cents <= 0) {
      return new Response("Prix produit invalide", { status: 400, headers: corsHeaders });
    }
    if (listing.stock !== null && listing.stock < quantity) {
      return new Response("Stock insuffisant", { status: 400, headers: corsHeaders });
    }

    const { data: supplier, error: supplierError } = await supabase
      .from("profiles")
      .select("stripe_account_id, stripe_onboarded")
      .eq("id", listing.supplier_id)
      .single();

    if (supplierError || !supplier?.stripe_onboarded || !supplier.stripe_account_id) {
      return new Response("Fournisseur non disponible au paiement", { status: 409, headers: corsHeaders });
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("stripe_customer_id")
      .eq("id", user.id)
      .single();
    if (profileError || !profile) throw profileError || new Error("Profil acheteur introuvable");

    let customerId = profile.stripe_customer_id;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        metadata: { supabase_user_id: user.id },
      });
      customerId = customer.id;
      const { error: customerError } = await supabase
        .from("profiles")
        .update({ stripe_customer_id: customerId })
        .eq("id", user.id);
      if (customerError) throw customerError;
    }

    const amount = listing.price_cents * quantity;
    const applicationFee = Math.round(amount * 0.17);
    const netAmount = amount - applicationFee;
    const { data: order, error: orderError } = await supabase
      .from("orders")
      .insert({
        buyer_id: user.id,
        supplier_id: listing.supplier_id,
        listing_id: listing.id,
        quantity,
        unit_price_cents: listing.price_cents,
        gmv_cents: amount,
        commission_cents: applicationFee,
        net_cents: netAmount,
        delivery_address: delivery_address ?? null,
      })
      .select()
      .single();
    if (orderError || !order) throw orderError || new Error("Impossible de créer la commande");

    const { data: stockReserved, error: reservationError } = await supabase.rpc("reserve_listing_stock", {
      p_order_id: order.id,
      p_listing_id: listing.id,
      p_quantity: quantity,
    });
    if (reservationError || !stockReserved) {
      await supabase.from("orders").update({ status: "cancelled" }).eq("id", order.id);
      return new Response("Stock indisponible", { status: 409, headers: corsHeaders });
    }

    let paymentIntent;
    try {
      paymentIntent = await stripe.paymentIntents.create({
        amount,
        currency: "eur",
        customer: customerId,
        automatic_payment_methods: { enabled: true },
        application_fee_amount: applicationFee,
        transfer_data: {
          destination: supplier.stripe_account_id,
        },
        capture_method: "automatic",
        metadata: {
          order_id: order.id,
          listing_id: listing.id,
          buyer_id: user.id,
          supplier_id: listing.supplier_id,
          platform: "industrialflex",
        },
      }, {
        idempotencyKey: `order-${order.id}`,
      });
    } catch (paymentError) {
      const { error: cancelError } = await supabase
        .from("orders")
        .update({ status: "cancelled" })
        .eq("id", order.id);
      await supabase.rpc("release_listing_stock", { p_order_id: order.id });
      if (cancelError) console.error("Impossible d'annuler la commande après l'échec Stripe", cancelError);
      throw paymentError;
    }

    const { error: paymentIntentError } = await supabase
      .from("orders")
      .update({ stripe_payment_intent_id: paymentIntent.id })
      .eq("id", order.id);
    if (paymentIntentError) throw paymentIntentError;

    return new Response(
      JSON.stringify({ order, clientSecret: paymentIntent.client_secret }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (err) {
    console.error(err);
    const message = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
