// supabase/functions/create-connect-account/index.ts
// Crée un compte Stripe Connect Express pour un fournisseur/expert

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
    const token = req.headers.get("Authorization")?.replace("Bearer ", "");
    const { data: { user }, error: authError } = await supabase.auth.getUser(token!);
    if (authError || !user) return new Response("Non autorisé", { status: 401 });

    const { return_url, refresh_url } = await req.json();

    // Récupérer le profil du fournisseur
    const { data: profile } = await supabase
      .from("profiles")
      .select("stripe_account_id, company, first_name, last_name")
      .eq("id", user.id)
      .single();

    let accountId = profile?.stripe_account_id;

    // Créer le compte Connect s'il n'existe pas
    if (!accountId) {
      const account = await stripe.accounts.create({
        type: "express",
        country: "FR",
        email: user.email,
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
          sepa_debit_payments: { requested: true },
        },
        business_profile: {
          name: profile?.company || `${profile?.first_name} ${profile?.last_name}`,
          product_description: "Fournisseur industriel B2B sur IndustrialFlex",
          mcc: "7389", // Services aux entreprises
        },
        metadata: { supabase_user_id: user.id },
      });

      accountId = account.id;
      await supabase.from("profiles").update({ stripe_account_id: accountId }).eq("id", user.id);
    }

    // Générer le lien d'onboarding
    const accountLink = await stripe.accountLinks.create({
      account: accountId,
      refresh_url,
      return_url,
      type: "account_onboarding",
      collect: "eventually_due",
    });

    return new Response(
      JSON.stringify({ onboarding_url: accountLink.url, account_id: accountId }),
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
