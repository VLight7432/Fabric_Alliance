type OdooConfig = {
  url: string;
  database: string;
  username: string;
  password: string;
  ingestionUrl: string;
  connectorToken: string;
  batchSize?: number;
};

type OdooRecord = {
  id: number;
  write_date?: string;
  [key: string]: unknown;
};

type NormalizedRecord = {
  resource_type: "customer" | "order";
  external_id: string;
  source_updated_at?: string;
  payload: Record<string, unknown>;
};

class OdooClient {
  private uid: number | null = null;

  constructor(private readonly config: OdooConfig) {}

  private async jsonRpc(service: string, method: string, args: unknown[]) {
    const response = await fetch(`${this.config.url.replace(/\/$/, "")}/jsonrpc`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "call",
        params: { service, method, args },
        id: Date.now(),
      }),
    });
    if (!response.ok) throw new Error(`Odoo HTTP ${response.status}`);
    const result = await response.json();
    if (result.error) throw new Error(result.error.data?.message || "Odoo JSON-RPC error");
    return result.result;
  }

  async login() {
    this.uid = await this.jsonRpc("common", "authenticate", [
      this.config.database,
      this.config.username,
      this.config.password,
      {},
    ]);
    if (!this.uid) throw new Error("Authentification Odoo refusée");
  }

  async searchRead(model: string, fields: string[], domain: unknown[] = [], limit = 100, offset = 0) {
    if (!this.uid) throw new Error("Le client Odoo n'est pas authentifié");
    return await this.jsonRpc("object", "execute_kw", [
      this.config.database,
      this.uid,
      this.config.password,
      model,
      "search_read",
      [domain],
      { fields, limit, offset, order: "write_date asc, id asc" },
    ]) as OdooRecord[];
  }

  async searchReadAll(model: string, fields: string[], pageSize = 100) {
    const records: OdooRecord[] = [];
    for (let offset = 0; ; offset += pageSize) {
      const page = await this.searchRead(model, fields, [], pageSize, offset);
      records.push(...page);
      if (page.length < pageSize) return records;
      if (records.length >= 10_000) {
        throw new Error(`Synchronisation Odoo limitée à 10 000 enregistrements pour ${model}`);
      }
    }
  }
}

function normalizeCustomer(record: OdooRecord): NormalizedRecord {
  return {
    resource_type: "customer",
    external_id: String(record.id),
    source_updated_at: record.write_date,
    payload: {
      name: record.name || "",
      email: record.email || null,
      phone: record.phone || null,
      vat: record.vat || null,
      company_type: record.company_type || null,
      active: record.active !== false,
    },
  };
}

function normalizeOrder(record: OdooRecord): NormalizedRecord {
  const partner = Array.isArray(record.partner_id) ? record.partner_id : [];
  return {
    resource_type: "order",
    external_id: String(record.id),
    source_updated_at: record.write_date,
    payload: {
      reference: record.name || String(record.id),
      state: record.state || null,
      customer_external_id: partner[0] ? String(partner[0]) : null,
      customer_name: partner[1] || null,
      order_date: record.date_order || null,
      amount_total: typeof record.amount_total === "number" ? record.amount_total : null,
      currency: record.currency_id || null,
    },
  };
}

async function postBatch(config: OdooConfig, records: NormalizedRecord[], index: number) {
  const requestId = `odoo-${new Date().toISOString().replace(/\W/g, "")}-${index}`;
  const response = await fetch(config.ingestionUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.connectorToken}`,
      "Content-Type": "application/json",
      "x-request-id": requestId,
    },
    body: JSON.stringify({
      request_id: requestId,
      records,
    }),
  });
  if (!response.ok) throw new Error(`Fabric'Alliance ingestion HTTP ${response.status}: ${await response.text()}`);
  return await response.json();
}

export async function syncOdoo(config: OdooConfig) {
  const batchSize = Math.min(Math.max(config.batchSize || 100, 1), 100);
  const client = new OdooClient(config);
  await client.login();

  const [customers, orders] = await Promise.all([
    client.searchReadAll("res.partner", ["name", "email", "phone", "vat", "company_type", "active", "write_date"]),
    client.searchReadAll("sale.order", ["name", "state", "partner_id", "date_order", "amount_total", "currency_id", "write_date"]),
  ]);
  const records = [...customers.map(normalizeCustomer), ...orders.map(normalizeOrder)];
  const results = [];
  for (let index = 0; index < records.length; index += batchSize) {
    results.push(await postBatch(config, records.slice(index, index + batchSize), index / batchSize));
  }
  return { customers: customers.length, orders: orders.length, batches: results.length, results };
}

function configFromEnv(): OdooConfig {
  const required = ["ODOO_URL", "ODOO_DATABASE", "ODOO_USERNAME", "ODOO_PASSWORD", "FABRIC_INGESTION_URL", "FABRIC_CONNECTOR_TOKEN"];
  for (const key of required) {
    if (!Deno.env.get(key)) throw new Error(`${key} est requis`);
  }
  return {
    url: Deno.env.get("ODOO_URL")!,
    database: Deno.env.get("ODOO_DATABASE")!,
    username: Deno.env.get("ODOO_USERNAME")!,
    password: Deno.env.get("ODOO_PASSWORD")!,
    ingestionUrl: Deno.env.get("FABRIC_INGESTION_URL")!,
    connectorToken: Deno.env.get("FABRIC_CONNECTOR_TOKEN")!,
  };
}

if (import.meta.main) {
  const result = await syncOdoo(configFromEnv());
  console.log(JSON.stringify(result));
}
