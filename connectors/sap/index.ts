type SapConfig = {
  businessPartnersUrl?: string;
  salesOrdersUrl?: string;
  apiToken: string;
  ingestionUrl: string;
  connectorToken: string;
  batchSize?: number;
};

type SapRecord = Record<string, unknown>;
type NormalizedRecord = {
  resource_type: "customer" | "order";
  external_id: string;
  source_updated_at?: string;
  payload: SapRecord;
};

const MAX_PAGE_BYTES = 10 * 1024 * 1024;
const MAX_RECORDS = 10_000;

export function extractSapPage(body: unknown) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("sap_response_invalid");
  const object = body as Record<string, unknown>;
  const legacy = object.d && typeof object.d === "object" ? object.d as Record<string, unknown> : null;
  const records = Array.isArray(object.value)
    ? object.value
    : Array.isArray(legacy?.results)
      ? legacy.results
      : null;
  if (!records) throw new Error("sap_collection_missing");
  return {
    records: records.filter(item => item && typeof item === "object") as SapRecord[],
    nextLink: typeof object["@odata.nextLink"] === "string"
      ? object["@odata.nextLink"]
      : typeof legacy?.__next === "string"
        ? legacy.__next
        : null,
  };
}

async function fetchCollection(url: string, apiToken: string) {
  const records: SapRecord[] = [];
  let nextUrl: string | null = url;
  while (nextUrl) {
    const response = await fetch(nextUrl, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${apiToken}`,
      },
    });
    if (!response.ok) throw new Error(`SAP HTTP ${response.status}`);
    const content = await response.text();
    if (new TextEncoder().encode(content).byteLength > MAX_PAGE_BYTES) throw new Error("sap_response_too_large");
    const page = extractSapPage(JSON.parse(content));
    records.push(...page.records);
    if (records.length > MAX_RECORDS) throw new Error("sap_record_limit_exceeded");
    nextUrl = page.nextLink;
  }
  return records;
}

function firstValue(record: SapRecord, keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (value !== undefined && value !== null && String(value).trim()) return value;
  }
  return undefined;
}

function sourceUpdatedAt(record: SapRecord) {
  const value = firstValue(record, ["LastChangeDateTime", "LastChangeDate", "ModifiedAt", "updated_at"]);
  if (!value) return undefined;
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) throw new Error("sap_invalid_updated_at");
  return date.toISOString();
}

function normalize(record: SapRecord, resourceType: "customer" | "order"): NormalizedRecord {
  const externalId = firstValue(record, resourceType === "customer"
    ? ["BusinessPartner", "CardCode", "Customer", "external_id", "id"]
    : ["SalesOrder", "DocNum", "OrderID", "external_id", "id"]);
  if (!externalId) throw new Error(`sap_${resourceType}_id_missing`);
  return {
    resource_type: resourceType,
    external_id: String(externalId),
    source_updated_at: sourceUpdatedAt(record),
    payload: record,
  };
}

async function postBatch(config: SapConfig, records: NormalizedRecord[], index: number) {
  const requestId = `sap-${new Date().toISOString().replace(/\W/g, "")}-${index}`;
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

export async function syncSap(config: SapConfig) {
  const batchSize = Math.min(Math.max(config.batchSize || 100, 1), 100);
  const [businessPartners, salesOrders] = await Promise.all([
    config.businessPartnersUrl ? fetchCollection(config.businessPartnersUrl, config.apiToken) : Promise.resolve([]),
    config.salesOrdersUrl ? fetchCollection(config.salesOrdersUrl, config.apiToken) : Promise.resolve([]),
  ]);
  const records = [
    ...businessPartners.map(record => normalize(record, "customer")),
    ...salesOrders.map(record => normalize(record, "order")),
  ];
  const results = [];
  for (let index = 0; index < records.length; index += batchSize) {
    results.push(await postBatch(config, records.slice(index, index + batchSize), index / batchSize));
  }
  return { customers: businessPartners.length, orders: salesOrders.length, batches: results.length, results };
}

function configFromEnv(): SapConfig {
  const required = ["SAP_API_TOKEN", "FABRIC_INGESTION_URL", "FABRIC_CONNECTOR_TOKEN"];
  for (const key of required) {
    if (!Deno.env.get(key)) throw new Error(`${key} est requis`);
  }
  if (!Deno.env.get("SAP_BUSINESS_PARTNERS_URL") && !Deno.env.get("SAP_SALES_ORDERS_URL")) {
    throw new Error("SAP_BUSINESS_PARTNERS_URL ou SAP_SALES_ORDERS_URL est requis");
  }
  return {
    businessPartnersUrl: Deno.env.get("SAP_BUSINESS_PARTNERS_URL"),
    salesOrdersUrl: Deno.env.get("SAP_SALES_ORDERS_URL"),
    apiToken: Deno.env.get("SAP_API_TOKEN")!,
    ingestionUrl: Deno.env.get("FABRIC_INGESTION_URL")!,
    connectorToken: Deno.env.get("FABRIC_CONNECTOR_TOKEN")!,
  };
}

if (import.meta.main) {
  console.log(JSON.stringify(await syncSap(configFromEnv())));
}
