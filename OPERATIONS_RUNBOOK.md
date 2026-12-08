# Runbook opérations pilote

## Objectif

Diagnostiquer un incident sans modifier directement les données métier ni
désactiver les contrôles de sécurité.

## Signaux à surveiller

- Webhook Stripe en réponse HTTP 4xx ou 5xx.
- Événement Stripe reçu mais non marqué `processed`.
- Écart entre paiement Stripe, commande, facture et journal d'audit.
- Transition métier refusée par une policy RLS ou une fonction Edge.
- Hausse des erreurs `Utils.log` sur authentification, synchronisation ou
  messagerie.
- Temps de réponse supérieur aux objectifs du pilote sur listes, dossiers et
  messages.

## Diagnostic webhook

1. Relever `stripeEventId` et `x-request-id` dans les logs Stripe et Supabase.
2. Vérifier la signature, l'horodatage et l'absence de rejeu hors tolérance.
3. Vérifier l'existence de l'événement dans `stripe_events`.
4. Vérifier le statut métier associé : commande, paiement, facture ou litige.
5. Rejouer uniquement depuis Stripe après avoir identifié la cause.
6. Vérifier que le rejeu retourne 200 sans créer de doublon.

Ne jamais désactiver la vérification `Stripe-Signature` pour corriger un
incident de production.

## Diagnostic d'une transition métier

1. Identifier le dossier, la commande et l'acteur.
2. Lire l'événement d'audit correspondant.
3. Vérifier le rôle, la policy RLS et la précondition de transition.
4. Vérifier les preuves requises : qualification, qualité, document ou facture.
5. Corriger la cause via le parcours métier autorisé, jamais par modification
   directe en base.

## Escalade

- **P0 — sécurité ou paiement bloqué** : suspendre l'ouverture commerciale,
  conserver les preuves et prévenir le responsable plateforme.
- **P1 — commande ou webhook en échec** : créer un incident corrélé par
  `stripeEventId` et `x-request-id`, puis traiter sous 30 minutes.
- **P2 — défaut d'interface ou de synchronisation partielle** : activer le
  fallback explicitement signalé et corriger sans masquer l'erreur.

## Clôture d'incident

- Cause racine documentée.
- Données réconciliées.
- Rejeu ou correction vérifié.
- Test de non-régression ajouté si le défaut est reproductible.
- Décision de communication et impact pilote enregistrés.
