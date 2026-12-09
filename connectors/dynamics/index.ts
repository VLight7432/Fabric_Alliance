type DynamicsConfig = {
  accountsUrl?: string;
  ordersUrl?: string;
  apiToken: string;
  ingestionUrl: string;
  connectorToken: string;
  batchSize?: number;
};

type DynamicsRecord = Record<string, unknown>;
type NormalizedRecord = {
  resource_type: "customer" | "order";
  external_id: string;
  source_updated_at?: string;
  payload: DynamicsRecord;
};

const MAX_PAGE_BYTES = 10 * 1024 * 1024;
const MAX_RECORDS = 10_000;

export function extractODataPage(body: unknown) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("dynamics_response_invalid");
  const object = body as Record<string, unknown>;
  if (!Array.isArray(object.value)) throw new Error("dynamics_value_collection_missing");
  return {
    records: object.value.filter(item => item && typeof item === "object") as DynamicsRecord[],
    nextLink: typeof object["@odata.nextLink"] === "string" ? object["@odata.nextLink"] : null,
  };
}

async function fetchCollection(url: string, apiToken: string) {
  const records: DynamicsRecord[] = [];
  let nextUrl: string | null = url;
  while (nextUrl) {
    const response = await fetch(nextUrl, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${apiToken}`,
        Prefer: "odata.maxpagesize=500",
      },
    });
    if (!response.ok) throw new Error(`Dynamics HTTP ${response.status}`);
    const content = await response.text();
    if (new TextEncoder().encode(content).byteLength > MAX_PAGE_BYTES) {
      throw new Error("dynamics_response_too_large");
    }
    const page = extractODataPage(JSON.parse(content));
    records.push(...page.records);
    if (records.length > MAX_RECORDS) throw new Error("dynamics_record_limit_exceeded");
    nextUrl = page.nextLink;
  }
  return records;
}

function firstValue(record: DynamicsRecord, keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (value !== undefined && value !== null && String(value).trim()) return value;
  }
  return undefined;
}

function sourceUpdatedAt(record: DynamicsRecord) {
  const value = firstValue(record, ["modifiedon", "modifiedOn", "updated_at"]);
  if (!value) return undefined;
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) throw new Error("dynamics_invalid_updated_at");
  return date.toISOString();
}

function normalize(record: DynamicsRecord, resourceType: "customer" | "order"): NormalizedRecord {
  const externalId = firstValue(record, resourceType === "customer"
    ? ["accountid", "accountId", "external_id", "id"]
    : ["salesorderid", "salesOrderId", "external_id", "id"]);
  if (!externalId) throw new Error(`dynamics_${resourceType}_id_missing`);
  return {
    resource_type: resourceType,
    external_id: String(externalId),
    source_updated_at: sourceUpdatedAt(record),
    payload: record,
  };
}

async function postBatch(config: DynamicsConfig, records: NormalizedRecord[], index: number) {
  const requestId = `dynamics-${new Date().toISOString().replace(/\W/g, "")}-${index}`;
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

export async function syncDynamics(config: DynamicsConfig) {
  const batchSize = Math.min(Math.max(config.batchSize || 100, 1), 100);
  const [accounts, orders] = await Promise.all([
    config.accountsUrl ? fetchCollection(config.accountsUrl, config.apiToken) : Promise.resolve([]),
    config.ordersUrl ? fetchCollection(config.ordersUrl, config.apiToken) : Promise.resolve([]),
  ]);
  const records = [
    ...accounts.map(record => normalize(record, "customer")),
    ...orders.map(record => normalize(record, "order")),
  ];
  const results = [];
  for (let index = 0; index < records.length; index += batchSize) {
    results.push(await postBatch(config, records.slice(index, index + batchSize), index / batchSize));
  }
  return { customers: accounts.length, orders: orders.length, batches: results.length, results };
}

function configFromEnv(): DynamicsConfig {
  const required = ["DYNAMICS_API_TOKEN", "FABRIC_INGESTION_URL", "FABRIC_CONNECTOR_TOKEN"];
  for (const key of required) {
    if (!Deno.env.get(key)) throw new Error(`${key} est requis`);
  }
  if (!Deno.env.get("DYNAMICS_ACCOUNTS_URL") && !Deno.env.get("DYNAMICS_ORDERS_URL")) {
    throw new Error("DYNAMICS_ACCOUNTS_URL ou DYNAMICS_ORDERS_URL est requis");
  }
  return {
    accountsUrl: Deno.env.get("DYNAMICS_ACCOUNTS_URL"),
    ordersUrl: Deno.env.get("DYNAMICS_ORDERS_URL"),
    apiToken: Deno.env.get("DYNAMICS_API_TOKEN")!,
    ingestionUrl: Deno.env.get("FABRIC_INGESTION_URL")!,
    connectorToken: Deno.env.get("FABRIC_CONNECTOR_TOKEN")!,
  };
}

if (import.meta.main) {
  console.log(JSON.stringify(await syncDynamics(configFromEnv())));
}
