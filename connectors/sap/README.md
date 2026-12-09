# Adaptateur SAP

Cet adaptateur cible SAP S/4HANA, SAP Business One ou un middleware SAP exposant OData. Les URLs exactes sont configurables afin de couvrir les variantes d’API et de tenant.

Variables :

```text
SAP_BUSINESS_PARTNERS_URL=https://sap.client.example/odata/BusinessPartner
SAP_SALES_ORDERS_URL=https://sap.client.example/odata/SalesOrder
SAP_API_TOKEN=...
FABRIC_INGESTION_URL=https://utxcsmqvwupdnewpbumj.supabase.co/functions/v1/ingest-erp-crm-records
FABRIC_CONNECTOR_TOKEN=ifx_...
```

Les réponses OData v4 (`value`, `@odata.nextLink`) et v2 (`d.results`, `d.__next`) sont acceptées. La pagination est suivie automatiquement avec une limite de 10 000 enregistrements par ressource.

Exécution :

```bash
deno run --allow-net --allow-env connectors/sap/index.ts
```

Le jeton SAP reste dans la passerelle du client et n’est jamais exposé au navigateur.
