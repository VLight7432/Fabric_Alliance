type CsvConfig = {
  customersPath?: string;
  ordersPath?: string;
  ingestionUrl: string;
  connectorToken: string;
  batchSize?: number;
};

type CsvRow = Record<string, string>;
type NormalizedRecord = {
  resource_type: "customer" | "order";
  external_id: string;
  source_updated_at?: string;
  payload: CsvRow;
};

const MAX_FILE_BYTES = 10 * 1024 * 1024;

export function parseCsv(input: string): CsvRow[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    const next = input[index + 1];
    if (character === '"' && quoted && next === '"') {
      value += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      row.push(value);
      value = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && next === "\n") index += 1;
      row.push(value);
      if (row.some(cell => cell.trim())) rows.push(row);
      row = [];
      value = "";
    } else {
      value += character;
    }
  }
  if (quoted) throw new Error("csv_unclosed_quote");
  if (value || row.length) {
    row.push(value);
    if (row.some(cell => cell.trim())) rows.push(row);
  }
  if (!rows.length) return [];

  const headers = rows[0].map(header => header.trim());
  if (headers.some(header => !header)) throw new Error("csv_empty_header");
  if (new Set(headers).size !== headers.length) throw new Error("csv_duplicate_header");
  return rows.slice(1).map(cells => Object.fromEntries(
    headers.map((header, index) => [header, (cells[index] || "").trim()]),
  ));
}

async function readCsv(path: string) {
  const content = await Deno.readTextFile(path);
  if (new TextEncoder().encode(content).byteLength > MAX_FILE_BYTES) {
    throw new Error(`csv_too_large:${path}`);
  }
  return parseCsv(content);
}

function getExternalId(row: CsvRow, keys: string[]) {
  for (const key of keys) {
    if (row[key]?.trim()) return row[key].trim();
  }
  throw new Error(`csv_external_id_missing:${keys.join("|")}`);
}

function getTimestamp(row: CsvRow) {
  const value = row.updated_at || row.write_date || row.modified_at;
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error("csv_invalid_updated_at");
  return date.toISOString();
}

function normalizeRows(rows: CsvRow[], resourceType: "customer" | "order"): NormalizedRecord[] {
  return rows.map(row => ({
    resource_type: resourceType,
    external_id: getExternalId(row, resourceType === "customer"
      ? ["external_id", "customer_id", "id"]
      : ["external_id", "order_id", "id", "reference"]),
    source_updated_at: getTimestamp(row),
    payload: row,
  }));
}

async function postBatch(config: CsvConfig, records: NormalizedRecord[], index: number) {
  const requestId = `csv-${new Date().toISOString().replace(/\W/g, "")}-${index}`;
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

export async function syncCsv(config: CsvConfig) {
  const batchSize = Math.min(Math.max(config.batchSize || 100, 1), 100);
  const records = [
    ...(config.customersPath ? normalizeRows(await readCsv(config.customersPath), "customer") : []),
    ...(config.ordersPath ? normalizeRows(await readCsv(config.ordersPath), "order") : []),
  ];
  const results = [];
  for (let index = 0; index < records.length; index += batchSize) {
    results.push(await postBatch(config, records.slice(index, index + batchSize), index / batchSize));
  }
  return {
    customers: records.filter(record => record.resource_type === "customer").length,
    orders: records.filter(record => record.resource_type === "order").length,
    batches: results.length,
    results,
  };
}

function configFromEnv(): CsvConfig {
  const ingestionUrl = Deno.env.get("FABRIC_INGESTION_URL");
  const connectorToken = Deno.env.get("FABRIC_CONNECTOR_TOKEN");
  if (!ingestionUrl || !connectorToken) throw new Error("FABRIC_INGESTION_URL et FABRIC_CONNECTOR_TOKEN sont requis");
  if (!Deno.env.get("CSV_CUSTOMERS_PATH") && !Deno.env.get("CSV_ORDERS_PATH")) {
    throw new Error("CSV_CUSTOMERS_PATH ou CSV_ORDERS_PATH est requis");
  }
  return {
    customersPath: Deno.env.get("CSV_CUSTOMERS_PATH"),
    ordersPath: Deno.env.get("CSV_ORDERS_PATH"),
    ingestionUrl,
    connectorToken,
  };
}

if (import.meta.main) {
  console.log(JSON.stringify(await syncCsv(configFromEnv())));
}
