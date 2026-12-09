# Adaptateur Sage

Cet adaptateur couvre les déploiements Sage exposant des ressources JSON, notamment Sage X3 ou un middleware Sage. Les URLs exactes sont configurables afin de ne pas imposer le même chemin à Sage 100, Sage X3 et aux installations personnalisées.

Variables :

```text
SAGE_CUSTOMERS_URL=https://sage.client.example/api/customers
SAGE_ORDERS_URL=https://sage.client.example/api/orders
SAGE_API_TOKEN=...
FABRIC_INGESTION_URL=https://utxcsmqvwupdnewpbumj.supabase.co/functions/v1/ingest-erp-crm-records
FABRIC_CONNECTOR_TOKEN=ifx_...
```

Les réponses doivent être un tableau JSON ou contenir une collection dans `data`, `items`, `results` ou `records`. Chaque enregistrement doit exposer un identifiant (`external_id`, `customer_id`, `order_id`, `code`, `reference` ou `id`).

Exécution :

```bash
deno run --allow-net --allow-env connectors/sage/index.ts
```

Le jeton Sage reste local à la passerelle. Aucun secret Sage n'est envoyé à la plateforme.
