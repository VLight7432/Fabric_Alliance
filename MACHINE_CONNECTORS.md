# Connecteurs de disponibilité machines

Les fournisseurs peuvent créer un connecteur depuis **Paramètres**. Le jeton généré n'est affiché qu'une seule fois et doit être conservé dans la passerelle locale, jamais dans le navigateur ou dans un dépôt.

## Ingestion générique

Endpoint :

```text
POST https://utxcsmqvwupdnewpbumj.supabase.co/functions/v1/ingest-machine-availability
Authorization: Bearer ifx_...
Content-Type: application/json
```

Payload :

```json
{
  "confirmed_at": "2026-12-09T10:00:00Z",
  "machines": [
    {
      "external_machine_id": "MACHINE-001",
      "title": "Tour CN 5 axes",
      "process": "Usinage CNC",
      "machine": "DMG MORI",
      "availability": "immediate",
      "stale_after_hours": 24
    }
  ]
}
```

Valeurs de disponibilité acceptées : `immediate`, `two_weeks`, `one_month`, `unavailable`.

La passerelle doit établir uniquement des connexions sortantes vers le système industriel. Les adaptateurs ERP, MES, OPC-UA et MQTT doivent convertir leurs données vers ce contrat sans exposer directement le réseau industriel à Supabase. Les lots sont limités à 100 machines et les erreurs sont rejetées explicitement.
