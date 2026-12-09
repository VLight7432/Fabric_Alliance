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

async function hashToken(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

function createToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return `ifx_${btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  try {
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Non autorisé" }, 401);
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) return json({ error: "Non autorisé" }, 401);

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();
    if (profileError) throw profileError;
    if (!["supplier", "admin"].includes(profile.role)) {
      return json({ error: "Réservé aux fournisseurs" }, 403);
    }

    const payload = await req.json();
    const name = typeof payload.name === "string" ? payload.name.trim() : "";
    const connectorType = typeof payload.connector_type === "string" ? payload.connector_type : "api";
    if (name.length < 2 || name.length > 120) return json({ error: "Nom de connecteur invalide" }, 400);
    if (!["api", "erp", "mes", "opc_ua", "mqtt", "csv"].includes(connectorType)) {
      return json({ error: "Type de connecteur invalide" }, 400);
    }

    const connectorToken = createToken();
    const { data: connector, error: insertError } = await supabase
      .from("machine_connectors")
      .insert({
        supplier_id: user.id,
        name,
        connector_type: connectorType,
        token_hash: await hashToken(connectorToken),
        token_prefix: connectorToken.slice(0, 12),
      })
      .select("id, name, connector_type, token_prefix, status, created_at")
      .single();
    if (insertError) throw insertError;

    return json({
      connector,
      token: connectorToken,
      warning: "Copiez ce jeton maintenant. Il ne sera plus affiché.",
    });
  } catch (error) {
    console.error("create-machine-connector failed", error);
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
});
