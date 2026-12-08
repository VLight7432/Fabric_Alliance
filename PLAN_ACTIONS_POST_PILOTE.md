# Plan d'action post-pilote IndustrialFlex

Date de référence : 7 décembre 2026

## Conclusions de la phase précédente

1. **Le socle technique est exploitable.** Supabase est la source distante des parcours connectés, les règles RLS et l'audit sont en place, et les fonctions Edge sont déployées.
2. **Le produit couvre un cycle métier industriel cohérent.** RFQ, capacités, expertise, propositions, commande, production, qualité, documents, facturation et litiges sont reliés.
3. **La sécurité applicative est un point fort.** L'isolation multi-utilisateur, la CSP stricte, la protection des webhooks et les contrôles d'accès sont validés par les tests disponibles.
4. **Le principal risque n'est plus le prototype, mais l'exploitation.** Il faut maintenant prouver la fiabilité en conditions réelles, formaliser les opérations et réduire le risque de déploiement.
5. **La profondeur métier doit passer de “workflow complet” à “règles commerciales pilotables”.** Les prochaines améliorations doivent porter sur les SLA, la tarification, les exceptions, les preuves et les indicateurs de performance.

## Objectif de la phase suivante

Passer d'une plateforme validée en sandbox à un pilote industriel contrôlé, mesurable et réversible, sans régression de sécurité ni perte de traçabilité.

## Priorités et critères de sortie

### P1 — Préparer le pilote réel

- Séparer clairement environnements local, staging et production.
- Revoir les secrets, les rôles, les domaines autorisés et les paramètres Stripe live.
- Effectuer une revue du worktree, créer des commits cohérents et établir une stratégie de rollback.
- Documenter les procédures de déploiement, migration et restauration.

**Sortie :** déploiement staging reproductible, rollback testé et aucun secret exposé.

### P2 — Tester les parcours métier avec utilisateurs pilotes

- Exécuter au moins un parcours complet acheteur et fournisseur.
- Tester les variantes : refus, contre-proposition, retard, non-conformité, litige, remboursement et reprise après erreur.
- Vérifier les notifications, messages, documents et journaux d'audit à chaque transition.
- Mesurer les temps de réponse et les points d'abandon.

**Sortie :** scénarios métier signés par un acheteur pilote et un fournisseur pilote.

### P3 — Finaliser Stripe et la résilience financière

- Valider en staging les événements signés, retries, doublons, paiements échoués, remboursements et Connect.
- Vérifier la réconciliation entre Stripe, commandes, factures et journal d'audit.
- Ajouter des alertes sur les événements non traités et les échecs de paiement.

**Sortie :** aucun événement critique perdu, doublon correctement absorbé et rapprochement financier vérifiable.

### P4 — Industrialiser l'observabilité et le support

- Centraliser les erreurs frontend, Edge Functions, Supabase et Stripe.
- Définir des seuils d'alerte, un runbook incident et une procédure de support.
- Ajouter des identifiants de corrélation sur les parcours métier.
- Mettre en place des tableaux de bord : RFQ, conversion, délais, qualité, litiges et paiements.

**Sortie :** un incident pilote est détectable, diagnostiquable et rejouable sans accès manuel aux données sensibles.

### P5 — Renforcer la profondeur métier

- Formaliser les SLA par type de besoin et niveau de qualification.
- Introduire une grille de comparaison configurable : prix, délai, qualité, capacité et risque.
- Versionner les règles de qualification, les preuves requises et les motifs de refus.
- Définir les règles de commission, pénalité, retenue et remboursement.

**Sortie :** les décisions métier sont explicables, auditables et indépendantes du code de présentation.

### P6 — Performance, gouvernance et exploitation

- Traiter les index et alertes de performance réellement observés.
- Ajouter des tests de charge ciblés sur listes, dossiers, messages et webhooks.
- Définir rétention, anonymisation, sauvegardes et restauration RGPD.
- Mettre en place une CI obligatoire : syntaxe, E2E, pgTAP, lint, audit et scan secrets.

**Sortie :** pipeline bloquant sur les régressions critiques et objectifs de disponibilité documentés.

## Cadencement proposé

### Jours 1–30 — Pilote contrôlé

- staging reproductible ;
- revue Git et secrets ;
- parcours utilisateurs réels ;
- Stripe staging complet ;
- runbook incidents.

### Jours 31–60 — Stabilisation

- correction des écarts pilotes ;
- tableaux de bord opérationnels ;
- tests de charge ciblés ;
- règles métier versionnées ;
- première revue de performance.

### Jours 61–90 — Décision de mise en production

- répétition générale ;
- validation RGPD et restauration ;
- revue sécurité finale ;
- décision go/no-go documentée ;
- activation progressive avec rollback prêt.

## Indicateurs de décision

- 0 régression critique de sécurité ou RLS.
- 100 % des événements Stripe critiques tracés et idempotents.
- 100 % des transitions métier critiques auditables.
- Taux de réussite E2E supérieur à 99 % sur le pipeline CI.
- Temps de détection et de diagnostic d'incident inférieur à 30 minutes.
- Aucun secret, identifiant démo ou fallback silencieux dans un parcours connecté.

## Décision actuelle

Le projet est **prêt pour un pilote staging contrôlé**, mais pas pour une ouverture commerciale générale. La prochaine décision doit être fondée sur les résultats utilisateurs, la résilience Stripe et la capacité d'exploitation, plutôt que sur l'ajout de nouvelles vues.
