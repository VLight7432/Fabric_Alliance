# Adaptateur Odoo

Cet adaptateur s'exécute dans la passerelle du client, pas dans Supabase. Il se connecte en sortie à Odoo via JSON-RPC, normalise les clients et commandes, puis les transmet à `ingest-erp-crm-records`.

Variables requises :

```text
ODOO_URL=https://odoo.client.example
ODOO_DATABASE=production
ODOO_USERNAME=integration@client.example
ODOO_PASSWORD=...
FABRIC_INGESTION_URL=https://utxcsmqvwupdnewpbumj.supabase.co/functions/v1/ingest-erp-crm-records
FABRIC_CONNECTOR_TOKEN=ifx_...
```

Exécution :

```bash
deno run --allow-net --allow-env connectors/odoo/index.ts
```

Le mot de passe Odoo et le jeton Fabric'Alliance restent dans le gestionnaire de secrets ou la passerelle du client. Ils ne doivent pas être transmis au frontend.
