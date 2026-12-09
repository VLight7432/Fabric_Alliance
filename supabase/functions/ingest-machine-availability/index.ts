import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_URL") || "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-request-id",
};
const availabilityValues = new Set(["immediate", "two_weeks", "one_month", "unavailable"]);
const availabilitySources = new Set(["manual", "erp", "mes", "api", "iot"]);
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;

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
    const requestId = payload.request_id || req.headers.get("x-request-id");
    if (typeof requestId !== "string" || !/^[A-Za-z0-9._:-]{8,120}$/.test(requestId)) {
      return json({ error: "request_id requis (8 à 120 caractères)" }, 400);
    }

    const { data: previousEvent, error: previousEventError } = await supabase
      .from("machine_connector_sync_events")
      .select("status, accepted_count, skipped_count, error_code")
      .eq("connector_id", connector.id)
      .eq("request_id", requestId)
      .maybeSingle();
    if (previousEventError) throw previousEventError;
    if (previousEvent) {
      return json({
        connector_id: connector.id,
        request_id: requestId,
        accepted: previousEvent.accepted_count,
        skipped: previousEvent.skipped_count,
        status: previousEvent.status,
        idempotent: true,
        error_code: previousEvent.error_code,
      });
    }

    const machines = Array.isArray(payload.machines) ? payload.machines : [];
    if (!machines.length || machines.length > 100) {
      return json({ error: "Le lot doit contenir 1 à 100 machines" }, 400);
    }
    const confirmedAt = payload.confirmed_at ? new Date(payload.confirmed_at) : new Date();
    if (Number.isNaN(confirmedAt.getTime())) return json({ error: "confirmed_at invalide" }, 400);
    if (confirmedAt.getTime() > Date.now() + MAX_CLOCK_SKEW_MS) {
      return json({ error: "confirmed_at ne peut pas être dans le futur" }, 400);
    }

    const seenIds = new Set<string>();
    const normalizedMachines = [];
    for (const machine of machines) {
      if (!machine || typeof machine !== "object" || Array.isArray(machine)) {
        return json({ error: "Chaque machine doit être un objet valide" }, 400);
      }
      const externalMachineId = typeof machine.external_machine_id === "string"
        ? machine.external_machine_id.trim()
        : "";
      const availability = machine.availability;
      const staleAfterHours = machine.stale_after_hours === undefined ? 24 : Number(machine.stale_after_hours);
      if (
        !externalMachineId
        || seenIds.has(externalMachineId)
        || !availabilityValues.has(availability)
        || !Number.isInteger(staleAfterHours)
        || staleAfterHours < 1
        || staleAfterHours > 720
      ) {
        return json({ error: "Chaque machine doit avoir un external_machine_id et une disponibilité valide" }, 400);
      }
      seenIds.add(externalMachineId);
      normalizedMachines.push({ machine, externalMachineId, availability, staleAfterHours });
    }

    const { data: existingRows, error: existingError } = await supabase
      .from("production_capacities")
      .select("external_machine_id, availability_last_confirmed_at")
      .eq("connector_id", connector.id)
      .in("external_machine_id", [...seenIds]);
    if (existingError) throw existingError;

    const existingById = new Map((existingRows || []).map(row => [row.external_machine_id, row]));
    const acceptedMachines = normalizedMachines.filter(({ externalMachineId }) => {
      const previous = existingById.get(externalMachineId);
      return !previous?.availability_last_confirmed_at
        || confirmedAt > new Date(previous.availability_last_confirmed_at);
    });
    const skipped = normalizedMachines.length - acceptedMachines.length;
    const source = availabilitySources.has(connector.connector_type) ? connector.connector_type : "api";

    const rows = acceptedMachines.map(({ machine, externalMachineId, availability, staleAfterHours }) => ({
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
          availability_stale_after_hours: staleAfterHours,
          updated_at: new Date().toISOString(),
        }));
    if (rows.length) {
      const { error: upsertError } = await supabase
        .from("production_capacities")
        .upsert(rows, { onConflict: "connector_id,external_machine_id" });
      if (upsertError) throw upsertError;
    }

    const { error: seenError } = await supabase
      .from("machine_connectors")
      .update({ last_seen_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", connector.id);
    if (seenError) throw seenError;

    const status = acceptedMachines.length && skipped ? "partial" : acceptedMachines.length ? "accepted" : "partial";
    const { error: eventError } = await supabase
      .from("machine_connector_sync_events")
      .insert({
        connector_id: connector.id,
        request_id: requestId,
        status,
        accepted_count: acceptedMachines.length,
        skipped_count: skipped,
      });
    if (eventError) throw eventError;

    return json({
      connector_id: connector.id,
      request_id: requestId,
      accepted: acceptedMachines.length,
      skipped,
      status,
      confirmed_at: confirmedAt.toISOString(),
    });
  } catch (error) {
    console.error("ingest-machine-availability failed", error);
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
});
