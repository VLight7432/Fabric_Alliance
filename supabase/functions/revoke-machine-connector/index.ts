import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_URL") || "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  try {
    const accessToken = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!accessToken) return json({ error: "Non autorisé" }, 401);
    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);
    if (authError || !user) return json({ error: "Non autorisé" }, 401);

    const { id } = await req.json();
    if (typeof id !== "string") return json({ error: "Identifiant de connecteur invalide" }, 400);
    const { data, error } = await supabase
      .from("machine_connectors")
      .update({ status: "revoked", revoked_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("supplier_id", user.id)
      .eq("status", "active")
      .select("id, status, revoked_at")
      .maybeSingle();
    if (error) throw error;
    if (!data) return json({ error: "Connecteur introuvable ou déjà révoqué" }, 404);
    return json({ connector: data });
  } catch (error) {
    console.error("revoke-machine-connector failed", error);
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
});
