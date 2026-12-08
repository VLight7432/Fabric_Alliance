import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@13.0.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, {
  apiVersion: "2023-10-16",
  httpClient: Stripe.createFetchHttpClient(),
});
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
      .select("role, stripe_account_id")
      .eq("id", user.id)
      .single();
    if (profileError) throw profileError;
    if (!["supplier", "expert"].includes(profile.role)) {
      return new Response("Réservé aux fournisseurs et experts", { status: 403 });
    }
    if (!profile.stripe_account_id) {
      return new Response(JSON.stringify({ onboarded: false, requirements: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const account = await stripe.accounts.retrieve(profile.stripe_account_id);
    const onboarded = Boolean(account.charges_enabled && account.payouts_enabled);
    const { error: updateError } = await supabase
      .from("profiles")
      .update({ stripe_onboarded: onboarded })
      .eq("id", user.id);
    if (updateError) throw updateError;

    return new Response(JSON.stringify({
      onboarded,
      charges_enabled: account.charges_enabled,
      payouts_enabled: account.payouts_enabled,
      requirements: account.requirements?.currently_due || [],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  } catch (error) {
    console.error("check-connect-status failed", error);
    return new Response(JSON.stringify({
      error: error instanceof Error ? error.message : String(error),
    }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
});
