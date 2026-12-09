# Adaptateur OPC-UA via passerelle

La passerelle OPC-UA doit rester sur le réseau industriel ou dans la DMZ du fournisseur. Elle lit les nœuds OPC-UA localement, puis expose une réponse HTTP JSON normalisée à l’adaptateur.

Variables :

```text
OPCUA_BRIDGE_URL=http://127.0.0.1:8080/api/machines
OPCUA_BRIDGE_TOKEN=...
OPCUA_POLL_INTERVAL_MS=30000
FABRIC_INGESTION_URL=https://utxcsmqvwupdnewpbumj.supabase.co/functions/v1/ingest-machine-availability
FABRIC_CONNECTOR_TOKEN=ifx_...
```

Réponse attendue :

```json
{
  "machines": [
    {
      "external_machine_id": "MACHINE-001",
      "status": "available",
      "confirmed_at": "2026-12-09T10:00:00Z"
    }
  ]
}
```

Le mapping OPC-UA (nœuds, namespaces, états machine) reste local au fournisseur. Aucun accès entrant à l’automate ou au réseau industriel n’est nécessaire.

Exécution :

```bash
deno run --allow-net --allow-env connectors/opcua/index.ts
```
