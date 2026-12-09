import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const availabilityValues = new Set(["immediate", "two_weeks", "one_month", "unavailable"]);
const availabilitySources = new Set(["manual", "erp", "mes", "api", "iot"]);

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

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  try {
    const connectorToken = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!connectorToken?.startsWith("ifx_")) return json({ error: "Jeton connecteur requis" }, 401);
    const tokenHash = await hashToken(connectorToken);
    const { data: connector, error: connectorError } = await supabase
      .from("machine_connectors")
      .select("id, supplier_id, connector_type, status")
      .eq("token_hash", tokenHash)
      .eq("status", "active")
      .single();
    if (connectorError || !connector) return json({ error: "Jeton connecteur invalide ou révoqué" }, 401);

    const payload = await req.json();
    const machines = Array.isArray(payload.machines) ? payload.machines : [];
    if (!machines.length || machines.length > 100) return json({ error: "Le lot doit contenir 1 à 100 machines" }, 400);
    const confirmedAt = payload.confirmed_at ? new Date(payload.confirmed_at) : new Date();
    if (Number.isNaN(confirmedAt.getTime())) return json({ error: "confirmed_at invalide" }, 400);

    let updated = 0;
    for (const machine of machines) {
      const externalMachineId = typeof machine.external_machine_id === "string"
        ? machine.external_machine_id.trim()
        : "";
      const availability = machine.availability;
      if (!externalMachineId || !availabilityValues.has(availability)) {
        return json({ error: "Chaque machine doit avoir un external_machine_id et une disponibilité valide" }, 400);
      }

      const source = availabilitySources.has(connector.connector_type) ? connector.connector_type : "api";
      const values = {
        supplier_id: connector.supplier_id,
        connector_id: connector.id,
        external_machine_id: externalMachineId,
        title: typeof machine.title === "string" && machine.title.trim() ? machine.title.trim() : externalMachineId,
        process: typeof machine.process === "string" && machine.process.trim() ? machine.process.trim() : "À qualifier",
        machine: machine.machine ?? null,
        description: machine.description ?? null,
        availability,
        availability_source: source,
        availability_last_confirmed_at: confirmedAt.toISOString(),
        availability_stale_after_hours: Math.min(Math.max(Number(machine.stale_after_hours) || 24, 1), 720),
        updated_at: new Date().toISOString(),
      };

      const { error: upsertError } = await supabase
        .from("production_capacities")
        .upsert(values, { onConflict: "connector_id,external_machine_id" });
      if (upsertError) throw upsertError;
      updated += 1;
    }

    const { error: seenError } = await supabase
      .from("machine_connectors")
      .update({ last_seen_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", connector.id);
    if (seenError) throw seenError;

    return json({ connector_id: connector.id, accepted: updated, confirmed_at: confirmedAt.toISOString() });
  } catch (error) {
    console.error("ingest-machine-availability failed", error);
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
});
