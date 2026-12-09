import mqtt from "npm:mqtt@5.10.2";
import { normalizeMachineMessage } from "./normalize.ts";

type MqttConfig = {
  url: string;
  topic: string;
  username?: string;
  password?: string;
  ingestionUrl: string;
  connectorToken: string;
};

async function postMachine(config: MqttConfig, machine: ReturnType<typeof normalizeMachineMessage>, messageId: string) {
  const response = await fetch(config.ingestionUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.connectorToken}`,
      "Content-Type": "application/json",
      "x-request-id": `mqtt-${messageId}`,
    },
    body: JSON.stringify({
      request_id: `mqtt-${messageId}`,
      confirmed_at: machine.confirmed_at,
      machines: [machine],
    }),
  });
  if (!response.ok) throw new Error(`Fabric'Alliance ingestion HTTP ${response.status}: ${await response.text()}`);
}

export function startMqttGateway(config: MqttConfig) {
  const client = mqtt.connect(config.url, {
    username: config.username,
    password: config.password,
    reconnectPeriod: 5_000,
  });
  client.on("connect", () => {
    client.subscribe(config.topic, { qos: 1 }, error => {
      if (error) console.error("MQTT subscription failed", error.message);
      else console.log(`MQTT gateway subscribed to ${config.topic}`);
    });
  });
  client.on("message", async (topic, rawMessage) => {
    try {
      const payload = JSON.parse(rawMessage.toString());
      const machine = normalizeMachineMessage(payload);
      const messageId = `${topic}-${machine.external_machine_id}-${machine.confirmed_at}`.replace(/\W/g, "_");
      await postMachine(config, machine, messageId);
    } catch (error) {
      console.error("MQTT message rejected", error instanceof Error ? error.message : String(error));
    }
  });
  client.on("error", error => console.error("MQTT client error", error.message));
  return client;
}

function configFromEnv(): MqttConfig {
  const required = ["MQTT_URL", "MQTT_TOPIC", "FABRIC_INGESTION_URL", "FABRIC_CONNECTOR_TOKEN"];
  for (const key of required) {
    if (!Deno.env.get(key)) throw new Error(`${key} est requis`);
  }
  return {
    url: Deno.env.get("MQTT_URL")!,
    topic: Deno.env.get("MQTT_TOPIC")!,
    username: Deno.env.get("MQTT_USERNAME"),
    password: Deno.env.get("MQTT_PASSWORD"),
    ingestionUrl: Deno.env.get("FABRIC_INGESTION_URL")!,
    connectorToken: Deno.env.get("FABRIC_CONNECTOR_TOKEN")!,
  };
}

if (import.meta.main) {
  startMqttGateway(configFromEnv());
  await new Promise(() => {});
}
