# Plan d'action IndustrialFlex

Objectif : atteindre une plateforme B2B industrielle exploitable en production, avec
des parcours métier persistants, une sécurité multi-utilisateur vérifiée et une
expérience accessible.

## État d'exécution

- [x] Phase 1 — Stabiliser le socle technique
- [ ] Phase 2 — Réduire les dépendances `DemoStore` *(en cours)*
- [ ] Phase 3 — Fermer les écarts du workflow métier
- [ ] Phase 4 — Valider la sécurité multi-utilisateur
- [ ] Phase 5 — Finaliser RGPD, documents et Stripe
- [ ] Phase 6 — Finaliser CSP et accessibilité *(en cours)*
- [ ] Phase 7 — Préparer la mise en production

## Avancées récentes

- Synchronisation partielle tolérante aux erreurs pour Dashboard, Capacités et Expertise.
- Libellés « démo » supprimés après hydratation distante réussie.
- Fallback Supabase explicite lorsque le SDK CDN est indisponible.
- Filtres Commandes et catégories Marketplace accessibles avec état ARIA synchronisé.
- Tests Axe étendus aux principales vues métier.
- Suite Supabase locale RLS/persistance exécutée : 55 tests passés.
- Toutes les Edge Functions passent `deno check` après correction de l'import du webhook Stripe.
- Historique des migrations local et distant aligné ; `supabase db lint --local` sans erreur.

## Phases et critères de sortie

### 1. Socle technique

- Serveur local HTTP fiable et indépendant des ressources externes non nécessaires.
- Erreurs Supabase, Stripe, CDN et Realtime explicites et journalisées.
- Tests E2E, smoke, accessibilité et audit des dépendances automatisés.

### 2. Synchronisation distante

- Utilisation des données Supabase dans les vues connectées.
- Synchronisation partielle tolérante aux erreurs d'endpoint.
- Fallback `DemoStore` limité au mode démo ou à une indisponibilité explicitement signalée.

### 3. Workflow métier

- Parcours RFQ, propositions, comparaison, commande, production, qualité,
  expédition, réception, non-conformité et clôture persistants.
- Transitions et montants contrôlés côté serveur.

### 4. Sécurité multi-utilisateur

- Tests avec plusieurs acheteurs et fournisseurs.
- Isolation RLS des commandes, messages, documents, factures et notifications.
- Protection contre usurpation, auto-approbation et modification de montant.

### 5. Conformité et paiements

- Rétention et anonymisation RGPD documentées.
- Suppression de compte et fichiers associés vérifiée.
- Stripe Connect, webhooks, signatures, retries et remboursements validés.

### 6. Frontend et accessibilité

- Suppression progressive de `style-src 'unsafe-inline'`.
- Vues principales sans violation Axe sérieuse ou critique.
- Navigation clavier, focus, rôles ARIA et états de chargement cohérents.

### 7. Production

- CI/CD avec tests, audit, scan secrets et déploiement staging.
- Monitoring des erreurs frontend, Edge Functions et webhooks.
- Sauvegarde, rollback et parcours de validation documentés.

## Validation actuelle

- 17 tests E2E passés.
- 7 contrôles d'accessibilité Axe.
- Smoke test HTTP passé.
- Audit des dépendances de production : 0 vulnérabilité.
- Suite pgTAP locale : 55 tests, 0 échec.
- `git diff --check` propre.

Dernière validation : 7 décembre 2026, 21:54.
