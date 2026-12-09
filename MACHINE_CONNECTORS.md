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
  "request_id": "mes-site-a-20261209-0001",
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

`request_id` est obligatoire et doit rester identique lors d'une nouvelle tentative. Une requête déjà acceptée est rejouée idempotemment. Les dates futures de plus de cinq minutes, les doublons dans un lot et les mises à jour plus anciennes que l'état courant sont refusés ou ignorés explicitement.

## ERP/CRM

Les données ERP/CRM non liées directement aux machines utilisent :

```text
POST https://utxcsmqvwupdnewpbumj.supabase.co/functions/v1/ingest-erp-crm-records
Authorization: Bearer ifx_...
Content-Type: application/json
```

```json
{
  "request_id": "erp-site-a-20261209-0001",
  "records": [
    {
      "resource_type": "customer",
      "external_id": "CLIENT-001",
      "source_updated_at": "2026-12-09T10:00:00Z",
      "payload": {
        "name": "Client industriel",
        "external_status": "active"
      }
    }
  ]
}
```

Types acceptés : `customer`, `contact`, `order`, `production_need`. Ce contrat fournit le socle commun ; chaque adaptateur SAP, Odoo, Sage, Dynamics ou Salesforce reste responsable de l'authentification auprès du système client et du mapping de ses champs.

Les retries avec le même `request_id` sont idempotents. Les payloads sont limités à 1 Mo par lot et 100 Ko par enregistrement. Les synchronisations sont journalisées dans `machine_connector_sync_events`.

La passerelle doit établir uniquement des connexions sortantes vers le système industriel. Les adaptateurs ERP, MES, OPC-UA et MQTT doivent convertir leurs données vers ce contrat sans exposer directement le réseau industriel à Supabase. Les lots sont limités à 100 machines et les erreurs sont rejetées explicitement.
