type SageConfig = {
  customersUrl?: string;
  ordersUrl?: string;
  apiToken: string;
  ingestionUrl: string;
  connectorToken: string;
  batchSize?: number;
};

type SageRecord = Record<string, unknown>;
type NormalizedRecord = {
  resource_type: "customer" | "order";
  external_id: string;
  source_updated_at?: string;
  payload: SageRecord;
};

const MAX_RESPONSE_BYTES = 10 * 1024 * 1024;

export function extractRecords(body: unknown): SageRecord[] {
  if (Array.isArray(body)) return body.filter(item => item && typeof item === "object") as SageRecord[];
  if (!body || typeof body !== "object") throw new Error("sage_response_invalid");
  const object = body as Record<string, unknown>;
  for (const key of ["data", "items", "results", "records"]) {
    if (Array.isArray(object[key])) {
      return object[key].filter(item => item && typeof item === "object") as SageRecord[];
    }
  }
  throw new Error("sage_response_collection_missing");
}

function firstValue(record: SageRecord, keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (value !== undefined && value !== null && String(value).trim()) return value;
  }
  return undefined;
}

function sourceUpdatedAt(record: SageRecord) {
  const value = firstValue(record, ["updated_at", "updatedAt", "last_update", "modified_at"]);
  if (!value) return undefined;
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) throw new Error("sage_invalid_updated_at");
  return date.toISOString();
}

function normalize(record: SageRecord, resourceType: "customer" | "order"): NormalizedRecord {
  const externalId = firstValue(record, resourceType === "customer"
    ? ["external_id", "customer_id", "code", "id"]
    : ["external_id", "order_id", "order_number", "reference", "id"]);
  if (!externalId) throw new Error(`sage_${resourceType}_id_missing`);
  return {
    resource_type: resourceType,
    external_id: String(externalId),
    source_updated_at: sourceUpdatedAt(record),
    payload: record,
  };
}

async function fetchCollection(url: string, apiToken: string) {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${apiToken}`,
    },
  });
  if (!response.ok) throw new Error(`Sage HTTP ${response.status}`);
  const content = await response.text();
  if (new TextEncoder().encode(content).byteLength > MAX_RESPONSE_BYTES) {
    throw new Error("sage_response_too_large");
  }
  return extractRecords(JSON.parse(content));
}

async function postBatch(config: SageConfig, records: NormalizedRecord[], index: number) {
  const requestId = `sage-${new Date().toISOString().replace(/\W/g, "")}-${index}`;
  const response = await fetch(config.ingestionUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.connectorToken}`,
      "Content-Type": "application/json",
      "x-request-id": requestId,
    },
    body: JSON.stringify({ request_id: requestId, records }),
  });
  if (!response.ok) throw new Error(`Fabric'Alliance ingestion HTTP ${response.status}: ${await response.text()}`);
  return await response.json();
}

export async function syncSage(config: SageConfig) {
  const batchSize = Math.min(Math.max(config.batchSize || 100, 1), 100);
  const [customers, orders] = await Promise.all([
    config.customersUrl ? fetchCollection(config.customersUrl, config.apiToken) : Promise.resolve([]),
    config.ordersUrl ? fetchCollection(config.ordersUrl, config.apiToken) : Promise.resolve([]),
  ]);
  const records = [
    ...customers.map(record => normalize(record, "customer")),
    ...orders.map(record => normalize(record, "order")),
  ];
  const results = [];
  for (let index = 0; index < records.length; index += batchSize) {
    results.push(await postBatch(config, records.slice(index, index + batchSize), index / batchSize));
  }
  return { customers: customers.length, orders: orders.length, batches: results.length, results };
}

function configFromEnv(): SageConfig {
  const required = ["SAGE_API_TOKEN", "FABRIC_INGESTION_URL", "FABRIC_CONNECTOR_TOKEN"];
  for (const key of required) {
    if (!Deno.env.get(key)) throw new Error(`${key} est requis`);
  }
  if (!Deno.env.get("SAGE_CUSTOMERS_URL") && !Deno.env.get("SAGE_ORDERS_URL")) {
    throw new Error("SAGE_CUSTOMERS_URL ou SAGE_ORDERS_URL est requis");
  }
  return {
    customersUrl: Deno.env.get("SAGE_CUSTOMERS_URL"),
    ordersUrl: Deno.env.get("SAGE_ORDERS_URL"),
    apiToken: Deno.env.get("SAGE_API_TOKEN")!,
    ingestionUrl: Deno.env.get("FABRIC_INGESTION_URL")!,
    connectorToken: Deno.env.get("FABRIC_CONNECTOR_TOKEN")!,
  };
}

if (import.meta.main) {
  console.log(JSON.stringify(await syncSage(configFromEnv())));
}
