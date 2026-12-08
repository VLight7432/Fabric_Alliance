# Décision d'ouverture live

Ce document ne constitue pas une autorisation de mise en production. La
décision doit être prise après le pilote staging et signée par le responsable
produit et le responsable plateforme.

## Conditions bloquantes

- [ ] Aucun défaut P0/P1 ouvert sur authentification, RLS, paiement ou perte de
      traçabilité.
- [ ] Parcours acheteur et fournisseur signés sur staging.
- [ ] Paiements échoués, remboursements, doublons, retries et litiges Stripe
      réconciliés.
- [ ] Sauvegarde/restauration exécutée avec RPO et RTO mesurés.
- [ ] CI obligatoire verte : syntaxe, Edge Functions, E2E, pgTAP, lint, audit
      et scan secrets.
- [ ] Rollback testé et secrets live vérifiés sans exposition client.

## Critères mesurables

| Critère | Seuil | Résultat | Preuve |
| --- | --- | --- | --- |
| Régressions sécurité/RLS | 0 critique |  |  |
| Événements Stripe critiques tracés | 100 % |  |  |
| Transitions critiques auditables | 100 % |  |  |
| Réussite CI | > 99 % |  |  |
| Détection et diagnostic incident | < 30 min |  |  |
| RPO / RTO | validés par le pilote |  |  |

## Décision

- [ ] GO progressif avec rollback disponible
- [ ] NO-GO — corrections requises
- [ ] NO-GO — preuves insuffisantes

Responsable produit :
Responsable plateforme :
Date :
Commentaire :
