# Adaptateur Microsoft Dynamics 365

Cet adaptateur cible Dynamics 365 Dataverse via OData. Le jeton OAuth/Dataverse est obtenu et conservé dans la passerelle du client ; il n'est jamais envoyé au frontend ni stocké dans Supabase.

Variables :

```text
DYNAMICS_ACCOUNTS_URL=https://org.crm.dynamics.com/api/data/v9.2/accounts?$select=accountid,name,emailaddress1,modifiedon
DYNAMICS_ORDERS_URL=https://org.crm.dynamics.com/api/data/v9.2/salesorders?$select=salesorderid,name,statuscode,modifiedon
DYNAMICS_API_TOKEN=...
FABRIC_INGESTION_URL=https://utxcsmqvwupdnewpbumj.supabase.co/functions/v1/ingest-erp-crm-records
FABRIC_CONNECTOR_TOKEN=ifx_...
```

Les réponses doivent respecter le format OData avec une collection `value`. La pagination `@odata.nextLink` est suivie automatiquement, avec une limite de 10 000 enregistrements par ressource.

Exécution :

```bash
deno run --allow-net --allow-env connectors/dynamics/index.ts
```
