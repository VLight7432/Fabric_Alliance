# Passerelle MQTT

Cette passerelle s'exécute dans la DMZ ou sur le site du fournisseur. Elle s'abonne à un topic MQTT, valide les messages machines et appelle `ingest-machine-availability`.

Variables :

```text
MQTT_URL=mqtts://broker.client.example:8883
MQTT_TOPIC=fabric/machines/+/availability
MQTT_USERNAME=...
MQTT_PASSWORD=...
FABRIC_INGESTION_URL=https://utxcsmqvwupdnewpbumj.supabase.co/functions/v1/ingest-machine-availability
FABRIC_CONNECTOR_TOKEN=ifx_...
```

Payload minimal :

```json
{
  "external_machine_id": "MACHINE-001",
  "availability": "immediate",
  "confirmed_at": "2026-12-09T10:00:00Z"
}
```

Les statuts `available`, `unavailable` et `maintenance` sont également compris. Toute autre valeur est rejetée. Le broker et les secrets restent dans l'infrastructure du fournisseur.

Exécution :

```bash
deno run --allow-net --allow-env connectors/mqtt/index.ts
```
