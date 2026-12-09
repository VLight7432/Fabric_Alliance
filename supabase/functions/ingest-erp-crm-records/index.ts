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
const resourceTypes = new Set(["customer", "contact", "order", "production_need"]);
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;
const MAX_BODY_BYTES = 1024 * 1024;
const MAX_RECORD_BYTES = 100_000;
type NormalizedRecord = {
  connector_id: string;
  supplier_id: string;
  resource_type: string;
  external_id: string;
  payload: Record<string, unknown>;
  source_updated_at: string | null;
  synced_at: string;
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

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  try {
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!token?.startsWith("ifx_")) return json({ error: "Jeton connecteur requis" }, 401);
    const { data: connector, error: connectorError } = await supabase
      .from("machine_connectors")
      .select("id, supplier_id, connector_type, status")
      .eq("token_hash", await hashToken(token))
      .eq("status", "active")
      .single();
    if (connectorError || !connector) return json({ error: "Jeton connecteur invalide ou révoqué" }, 401);
    if (!["api", "erp", "crm"].includes(connector.connector_type)) {
      return json({ error: "Ce connecteur n'est pas autorisé pour les données ERP/CRM" }, 403);
    }

    const rawBody = await req.text();
    if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
      return json({ error: "Payload trop volumineux (1 Mo maximum)" }, 413);
    }
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return json({ error: "JSON invalide" }, 400);
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return json({ error: "Le payload doit être un objet JSON" }, 400);
    }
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
    const records = Array.isArray(payload.records) ? payload.records : [];
    if (!records.length || records.length > 100) return json({ error: "Le lot doit contenir 1 à 100 enregistrements" }, 400);

    const identities = new Set<string>();
    const normalized: NormalizedRecord[] = records.map((rawRecord: unknown) => {
      if (!rawRecord || typeof rawRecord !== "object" || Array.isArray(rawRecord)) throw new Error("record_invalid");
      const record = rawRecord as Record<string, unknown>;
      const sourceUpdatedAt = record.source_updated_at ? new Date(String(record.source_updated_at)) : null;
      if (sourceUpdatedAt && Number.isNaN(sourceUpdatedAt.getTime())) throw new Error("source_updated_at_invalid");
      if (sourceUpdatedAt && sourceUpdatedAt.getTime() > Date.now() + MAX_CLOCK_SKEW_MS) throw new Error("source_updated_at_future");
      if (typeof record.resource_type !== "string"
        || !resourceTypes.has(record.resource_type)
        || typeof record.external_id !== "string"
        || !record.external_id.trim()) {
        throw new Error("record_identity_invalid");
      }
      const identity = `${String(record.resource_type)}:${record.external_id.trim()}`;
      if (identities.has(identity)) throw new Error("record_duplicate");
      identities.add(identity);
      if (!record.payload || typeof record.payload !== "object" || Array.isArray(record.payload)) {
        throw new Error("record_payload_invalid");
      }
      if (new TextEncoder().encode(JSON.stringify(record.payload)).byteLength > MAX_RECORD_BYTES) {
        throw new Error("record_payload_too_large");
      }
      return {
        connector_id: connector.id,
        supplier_id: connector.supplier_id,
        resource_type: String(record.resource_type),
        external_id: record.external_id.trim(),
        payload: record.payload as Record<string, unknown>,
        source_updated_at: sourceUpdatedAt?.toISOString() || null,
        synced_at: new Date().toISOString(),
      };
    });

    const { data: existing, error: existingError } = await supabase
      .from("integration_records")
      .select("resource_type, external_id, source_updated_at")
      .eq("connector_id", connector.id)
      .in("external_id", normalized.map(record => record.external_id));
    if (existingError) throw existingError;
    const existingByIdentity = new Map(
      (existing || []).map(record => [`${record.resource_type}:${record.external_id}`, record]),
    );
    const accepted = normalized.filter(record => {
      const previous = existingByIdentity.get(`${record.resource_type}:${record.external_id}`);
      return !previous?.source_updated_at
        || !record.source_updated_at
        || new Date(record.source_updated_at) > new Date(previous.source_updated_at);
    });

    if (accepted.length) {
      const { error: upsertError } = await supabase
        .from("integration_records")
        .upsert(accepted, { onConflict: "connector_id,resource_type,external_id" });
      if (upsertError) throw upsertError;
    }

    const { error: seenError } = await supabase
      .from("machine_connectors")
      .update({ last_seen_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", connector.id);
    if (seenError) throw seenError;

    const status = accepted.length && normalized.length > accepted.length
      ? "partial"
      : accepted.length
        ? "accepted"
        : "partial";
    const { error: eventError } = await supabase
      .from("machine_connector_sync_events")
      .insert({
        connector_id: connector.id,
        request_id: requestId,
        status,
        accepted_count: accepted.length,
        skipped_count: normalized.length - accepted.length,
      });
    if (eventError) throw eventError;

    return json({
      connector_id: connector.id,
      request_id: requestId,
      accepted: accepted.length,
      skipped: normalized.length - accepted.length,
      resource_types: [...new Set(accepted.map(record => record.resource_type))],
      status,
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : String(error);
    console.error("ingest-erp-crm-records failed", error);
    return json({ error: code }, 400);
  }
});
