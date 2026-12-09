# Runtime des connecteurs

Les adaptateurs utilisent `connectors/runtime.ts` pour les timeouts, retries et identifiants de requête stables.

Pour activer la dead-letter queue locale :

```bash
export CONNECTOR_DLQ_PATH=/var/lib/fabric/connectors/dead-letters.jsonl
deno run --allow-net --allow-env --allow-read --allow-write connectors/odoo/index.ts
```

Les erreurs réseau et HTTP 408/425/429/5xx sont retentées trois fois avec backoff. Les erreurs 4xx non récupérables sont rejetées immédiatement. Les lots non livrés sont écrits localement sans le jeton d’authentification.
