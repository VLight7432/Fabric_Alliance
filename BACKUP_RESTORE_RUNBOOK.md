# Runbook sauvegarde et restauration Supabase

## Pré-requis

- Projet staging sélectionné, jamais le projet live.
- Responsable habilité identifié.
- Fenêtre de maintenance communiquée.
- Export logique récent conservé hors du projet.
- Vérification du plan et du coût PITR avant activation.

## Test PITR managé

1. Ouvrir le projet staging dans le Dashboard Supabase.
2. Ouvrir les paramètres **Point in Time Recovery**.
3. Vérifier la période de récupération disponible et le RPO annoncé.
4. Activer PITR uniquement après validation du coût et de la rétention.
5. Choisir un point de restauration antérieur dans une fenêtre approuvée.
6. Restaurer le staging et noter l'heure de début et de fin.
7. Vérifier migrations, RLS, fonctions Edge, secrets, Storage et webhook.
8. Exécuter `supabase db test --linked supabase/tests`.
9. Vérifier les données métier critiques et mesurer le RTO.
10. Désactiver PITR si le pilote ne l'exige pas encore et documenter la décision.

## Critères de clôture

- [ ] RPO observé et acceptable.
- [ ] RTO observé et acceptable.
- [ ] 79 tests pgTAP passants après restauration.
- [ ] Aucune migration manquante.
- [ ] Aucun secret ou webhook perdu.
- [ ] Décision de rétention et coût approuvée.

## État staging contrôlé le 8 décembre 2026

`supabase backups list --project-ref utxcsmqvwupdnewpbumj` indique :

- sauvegardes physiques disponibles : WAL-G actif ;
- PITR : **désactivé** ;
- fenêtre de récupération : inexistante.

Le test PITR ne peut donc pas être exécuté sans activer l'option PITR depuis le
Dashboard Supabase, après validation explicite du coût et de la rétention.
