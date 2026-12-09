type OpcUaConfig = {
  bridgeUrl: string;
  bridgeToken?: string;
  ingestionUrl: string;
  connectorToken: string;
};

type BridgeMachine = {
  external_machine_id?: unknown;
  availability?: unknown;
  status?: unknown;
  title?: unknown;
  process?: unknown;
  machine?: unknown;
  description?: unknown;
  stale_after_hours?: unknown;
  confirmed_at?: unknown;
};

const statusMapping: Record<string, string> = {
  available: "immediate",
  unavailable: "unavailable",
  maintenance: "unavailable",
};

export function extractBridgeMachines(body: unknown): BridgeMachine[] {
  if (Array.isArray(body)) return body as BridgeMachine[];
  if (!body || typeof body !== "object") throw new Error("opcua_bridge_response_invalid");
  const object = body as Record<string, unknown>;
  if (!Array.isArray(object.machines)) throw new Error("opcua_bridge_machines_missing");
  return object.machines as BridgeMachine[];
}

function normalize(machine: BridgeMachine) {
  const externalMachineId = typeof machine.external_machine_id === "string"
    ? machine.external_machine_id.trim()
    : "";
  const availability = typeof machine.availability === "string"
    ? machine.availability
    : typeof machine.status === "string"
      ? statusMapping[machine.status]
      : undefined;
  if (!externalMachineId || !availability) throw new Error("opcua_machine_invalid");
  if (!["immediate", "two_weeks", "one_month", "unavailable"].includes(availability)) {
    throw new Error("opcua_availability_invalid");
  }
  return {
    external_machine_id: externalMachineId,
    availability,
    title: typeof machine.title === "string" ? machine.title : undefined,
    process: typeof machine.process === "string" ? machine.process : undefined,
    machine: typeof machine.machine === "string" ? machine.machine : undefined,
    description: typeof machine.description === "string" ? machine.description : undefined,
    stale_after_hours: machine.stale_after_hours === undefined ? 24 : Number(machine.stale_after_hours),
    confirmed_at: machine.confirmed_at || new Date().toISOString(),
  };
}

export async function syncOpcUaBridge(config: OpcUaConfig) {
  const response = await fetch(config.bridgeUrl, {
    headers: {
      Accept: "application/json",
      ...(config.bridgeToken ? { Authorization: `Bearer ${config.bridgeToken}` } : {}),
    },
  });
  if (!response.ok) throw new Error(`OPC-UA bridge HTTP ${response.status}`);
  const machines = extractBridgeMachines(await response.json()).map(normalize);
  if (!machines.length) return { accepted: 0, skipped: 0 };
  const requestId = `opcua-${new Date().toISOString().replace(/\W/g, "")}`;
  const ingestionResponse = await fetch(config.ingestionUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.connectorToken}`,
      "Content-Type": "application/json",
      "x-request-id": requestId,
    },
    body: JSON.stringify({
      request_id: requestId,
      confirmed_at: new Date().toISOString(),
      machines,
    }),
  });
  if (!ingestionResponse.ok) {
    throw new Error(`Fabric'Alliance ingestion HTTP ${ingestionResponse.status}: ${await ingestionResponse.text()}`);
  }
  return await ingestionResponse.json();
}

function configFromEnv(): OpcUaConfig {
  const required = ["OPCUA_BRIDGE_URL", "FABRIC_INGESTION_URL", "FABRIC_CONNECTOR_TOKEN"];
  for (const key of required) {
    if (!Deno.env.get(key)) throw new Error(`${key} est requis`);
  }
  return {
    bridgeUrl: Deno.env.get("OPCUA_BRIDGE_URL")!,
    bridgeToken: Deno.env.get("OPCUA_BRIDGE_TOKEN"),
    ingestionUrl: Deno.env.get("FABRIC_INGESTION_URL")!,
    connectorToken: Deno.env.get("FABRIC_CONNECTOR_TOKEN")!,
  };
}

if (import.meta.main) {
  const config = configFromEnv();
  const intervalMs = Math.max(Number(Deno.env.get("OPCUA_POLL_INTERVAL_MS") || 30_000), 5_000);
  const poll = async () => {
    try {
      console.log(JSON.stringify(await syncOpcUaBridge(config)));
    } catch (error) {
      console.error("OPC-UA bridge sync failed", error instanceof Error ? error.message : String(error));
    }
  };
  await poll();
  setInterval(poll, intervalMs);
  await new Promise(() => {});
}
