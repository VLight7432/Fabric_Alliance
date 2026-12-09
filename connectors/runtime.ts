export type NormalizedIntegrationRecord = {
  resource_type: "customer" | "order" | "contact" | "production_need";
  external_id: string;
  source_updated_at?: string;
  payload: Record<string, unknown>;
};

export type NormalizedMachine = {
  external_machine_id: string;
  availability: string;
  confirmed_at?: string;
  [key: string]: unknown;
};

const RETRYABLE_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);
class NonRetryableConnectorError extends Error {}

async function writeDeadLetter(body: unknown, error: Error) {
  const path = Deno.env.get("CONNECTOR_DLQ_PATH");
  if (!path) return;
  try {
    const directory = path.slice(0, path.lastIndexOf("/"));
    if (directory) await Deno.mkdir(directory, { recursive: true });
    await Deno.writeTextFile(path, `${JSON.stringify({
      created_at: new Date().toISOString(),
      error: error.message,
      body,
    })}\n`, { append: true });
  } catch (writeError) {
    console.error("Unable to persist connector dead letter", writeError);
  }
}

export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 15_000,
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function stableRequestId(source: string, value: unknown) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(value)),
  );
  const suffix = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("").slice(0, 24);
  return `${source}-${suffix}`;
}

async function postJsonWithRetry(url: string, headers: HeadersInit, body: unknown) {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetchWithTimeout(url, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (response.ok) return await response.json();
      const detail = await response.text();
      if (!RETRYABLE_STATUSES.has(response.status)) {
        throw new NonRetryableConnectorError(`Fabric'Alliance ingestion HTTP ${response.status}: ${detail}`);
      }
      lastError = new Error(`Fabric'Alliance ingestion HTTP ${response.status}: ${detail}`);
    } catch (error) {
      if (error instanceof NonRetryableConnectorError) {
        await writeDeadLetter(body, error);
        throw error;
      }
      lastError = error instanceof Error ? error : new Error(String(error));
    }
    await new Promise(resolve => setTimeout(resolve, 500 * (2 ** attempt)));
  }
  const finalError = lastError || new Error("Échec d'ingestion");
  await writeDeadLetter(body, finalError);
  throw finalError;
}

export async function postIntegrationBatches(
  ingestionUrl: string,
  connectorToken: string,
  source: string,
  records: NormalizedIntegrationRecord[],
  batchSize = 100,
) {
  const results = [];
  for (let index = 0; index < records.length; index += batchSize) {
    const batch = records.slice(index, index + batchSize);
    const requestId = await stableRequestId(source, batch);
    results.push(await postJsonWithRetry(ingestionUrl, {
      Authorization: `Bearer ${connectorToken}`,
      "x-request-id": requestId,
    }, { request_id: requestId, records: batch }));
  }
  return results;
}

export async function postMachineBatches(
  ingestionUrl: string,
  connectorToken: string,
  source: string,
  machines: NormalizedMachine[],
  confirmedAt: string,
) {
  const requestId = await stableRequestId(source, { confirmedAt, machines });
  return await postJsonWithRetry(ingestionUrl, {
    Authorization: `Bearer ${connectorToken}`,
    "x-request-id": requestId,
  }, {
    request_id: requestId,
    confirmed_at: confirmedAt,
    machines,
  });
}
