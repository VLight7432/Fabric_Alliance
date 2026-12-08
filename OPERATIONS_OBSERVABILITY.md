# Observabilité et astreinte

Ce document complète `OPERATIONS_RUNBOOK.md`. Il définit les contrôles
automatisables et les preuves attendues avant un pilote réel.

## Contrôle synthétique

Le workflow GitHub `Operations smoke` exécute `scripts/smoke.js` toutes les
15 minutes et peut être lancé manuellement. Il vérifie que l’URL configurée
dans le secret `INDUSTRIALFLEX_SMOKE_URL` répond et contient les marqueurs
applicatifs essentiels.

Configuration recommandée :

1. Utiliser l’URL staging IndustrialFlex accessible depuis GitHub Actions.
2. Surcharger la cible avec `INDUSTRIALFLEX_SMOKE_URL` si nécessaire.
3. Activer les notifications d’échec du workflow pour le responsable de garde.
4. Conserver un lien vers les exécutions échouées dans le journal d’incident.

La cible par défaut est `https://vlight7432.github.io/Fabric_Alliance/`.
Une URL `localhost` ne peut pas être utilisée par ce contrôle planifié.

## Alertes obligatoires

| Signal | Seuil pilote | Source | Action |
| --- | ---: | --- | --- |
| Smoke applicatif en échec | 1 exécution | GitHub Actions | P1, vérifier disponibilité et déploiement |
| Webhook Stripe en 4xx/5xx | 1 événement | Stripe Workbench | P1, corréler `stripeEventId` |
| Événement Stripe non traité | > 5 min | Supabase `stripe_events` | P1, diagnostiquer puis rejouer |
| Erreurs Edge Functions | 3 en 10 min | Supabase Logs | P1, identifier fonction et version |
| RLS ou erreur d’authentification | hausse anormale | Supabase Logs | P0 si accès indu, sinon P1 |

Les seuils doivent être configurés dans les outils respectifs. Le dépôt ne
prétend pas créer automatiquement les alertes Supabase ou Stripe.

## Tableau de bord minimal

Le tableau de bord de garde doit afficher, sur une fenêtre de 24 heures :

- disponibilité du smoke applicatif ;
- erreurs et latence des Edge Functions ;
- événements Stripe traités, échoués et rejouables ;
- commandes sans paiement réconcilié ;
- remboursements ou litiges en attente ;
- dernière exécution CI et dernier déploiement.

## Astreinte

- **P0** : responsable plateforme immédiatement, ouverture commerciale
  suspendue, accusé de réception sous 15 minutes.
- **P1** : responsable plateforme sous 30 minutes, incident corrélé et
  diagnostic dans `OPERATIONS_RUNBOOK.md`.
- **P2** : traitement au prochain créneau ouvré, sans masquer l’erreur.

Avant le pilote, renseigner dans le système d’astreinte le nom du responsable,
le canal d’escalade et le remplaçant. Tant que ces champs ne sont pas remplis,
la capacité d’astreinte n’est pas démontrée.
