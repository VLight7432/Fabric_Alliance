# Checklist RGPD, sauvegarde et restauration

Statut : validation technique staging effectuée le 7 décembre 2026. Les
contrôles manuels de la plateforme Supabase managée restent à confirmer par le
responsable habilité avant un engagement contractuel.

## Données et rétention

- [ ] Inventorier profils, messages, commandes, documents, factures, audit et
      événements Stripe.
- [ ] Documenter finalité, durée de conservation et propriétaire de chaque
      catégorie.
- [ ] Vérifier que les logs ne contiennent ni secret ni contenu inutile.
- [ ] Vérifier l'expiration des documents et des URLs signées.

## Droits utilisateurs

- [ ] Exporter les données d'un compte de test.
- [ ] Supprimer un compte de test après révocation globale des sessions.
- [ ] Vérifier la suppression ou anonymisation des profils liés.
- [ ] Vérifier le traitement des documents privés et des messages associés.
- [ ] Vérifier l'absence d'accès après suppression et après expiration du JWT.

## Sauvegarde et restauration

- [ ] Définir la fréquence et la rétention des sauvegardes Supabase.
- [ ] Restaurer une copie dans un projet staging isolé.
- [ ] Rejouer les migrations et vérifier l'alignement du schéma.
- [ ] Exécuter les 55 tests pgTAP après restauration.
- [ ] Vérifier les fonctions Edge, secrets et webhook après restauration.
- [ ] Mesurer le RPO et le RTO obtenus.

## Preuves de clôture

- Responsable :
- Environnement :
- Date :
- RPO observé :
- RTO observé :
- Liens vers les journaux ou rapports :
- Écarts ouverts :

## Validation technique exécutée

- Export logique staging : réussi en 3 secondes, fichier de 120 807 octets.
- Restauration dans une base locale isolée : réussie en moins d'une seconde.
- Schéma restauré vérifié : 31 tables publiques, commandes, contrats et
  créneaux de capacité présents.
- Limite : cette preuve ne remplace pas un test de restauration PITR ou
  sauvegarde managée Supabase réalisé depuis le tableau de bord.
- Procédure opérateur détaillée : `BACKUP_RESTORE_RUNBOOK.md`.
