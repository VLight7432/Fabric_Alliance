// supabase/functions/create-payment-intent/index.ts
// Crée un Payment Intent Stripe avec application_fee pour la commission IndustrialFlex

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
    if (authError || !user) return new Response("Non autorisé", { status: 401 });

    const { amount, currency, supplier_stripe_account, application_fee, metadata } = await req.json();

    // Récupérer ou créer le customer Stripe de l'acheteur
    const { data: profile } = await supabase.from("profiles").select("stripe_customer_id").eq("id", user.id).single();

    let customerId = profile?.stripe_customer_id;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        metadata: { supabase_user_id: user.id },
      });
      customerId = customer.id;
      await supabase.from("profiles").update({ stripe_customer_id: customerId }).eq("id", user.id);
    }

    // Créer le Payment Intent
    // on_behalf_of + transfer_data → le paiement va directement vers le compte Connect
    const paymentIntent = await stripe.paymentIntents.create({
      amount,
      currency: currency || "eur",
      customer: customerId,
      automatic_payment_methods: { enabled: true },
      application_fee_amount: application_fee, // commission IndustrialFlex (17%)
      transfer_data: {
        destination: supplier_stripe_account, // compte Connect du fournisseur
      },
      capture_method: "automatic",
      metadata: {
        ...metadata,
        platform: "industrialflex",
      },
    });

    return new Response(
      JSON.stringify({ id: paymentIntent.id, client_secret: paymentIntent.client_secret }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (err) {
    console.error(err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
