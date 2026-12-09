# Adaptateur CSV

Cet adaptateur convient aux ERP anciens ou aux fournisseurs qui exportent leurs données sans API. Il s'exécute dans la passerelle du fournisseur et transmet les fichiers clients/commandes à `ingest-erp-crm-records`.

Variables :

```text
CSV_CUSTOMERS_PATH=/var/lib/fabric/customers.csv
CSV_ORDERS_PATH=/var/lib/fabric/orders.csv
FABRIC_INGESTION_URL=https://utxcsmqvwupdnewpbumj.supabase.co/functions/v1/ingest-erp-crm-records
FABRIC_CONNECTOR_TOKEN=ifx_...
```

Les fichiers doivent contenir une colonne `external_id`, `customer_id`, `order_id`, `id` ou `reference`. Les colonnes `updated_at`, `write_date` ou `modified_at` sont utilisées pour empêcher le retour à une version ancienne.

Exécution :

```bash
deno run --allow-net --allow-env --allow-read connectors/csv/index.ts
```
