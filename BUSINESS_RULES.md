# Référentiel des règles commerciales

Version : 1.0
Statut : référentiel pilote à valider avec les premiers acheteurs et fournisseurs
Ce document décrit les règles métier qui doivent rester cohérentes entre
l'interface, les fonctions Edge, les migrations et les procédures support.
Une règle marquée **à confirmer** ne doit pas être présentée comme une garantie
contractuelle.

## 1. Rôles et responsabilités

| Domaine | Acheteur | Fournisseur | Plateforme |
| --- | --- | --- | --- |
| Publier un besoin ou une mission | Oui | Non | Contrôle de format |
| Déposer une capacité ou une proposition | Non | Oui | Contrôle de cohérence |
| Comparer les propositions | Oui | Non | Trace la décision |
| Approuver une qualification fournisseur | Oui | Non | Empêche l'auto-approbation |
| Approuver le contrôle qualité | Oui | Non | Bloque l'expédition si absent |
| Expédier | Non | Oui | Vérifie la qualité approuvée |
| Réceptionner ou ouvrir un litige | Oui | Non | Journalise la transition |
| Modifier les montants après décision | Non | Non | Refus serveur |

## 2. Cycle de consultation et proposition

1. Une RFQ, un besoin de production ou une mission doit contenir un périmètre,
   une quantité ou charge, une échéance et des contraintes explicites.
2. Une proposition doit préciser prix, délai et engagement qualité lorsque le
   type de consultation l'exige.
3. Le fournisseur peut retirer une proposition tant qu'elle n'est pas décidée.
4. Après acceptation, le prix et les champs financiers deviennent immuables.
5. Une décision doit comporter un acteur autorisé et rester visible dans
   l'audit.
6. La comparaison doit afficher au minimum prix, délai, qualification et
   risque ; le score ne remplace pas la décision de l'acheteur.

## 3. Qualification et qualité

- Une qualification fournisseur peut être `draft`, `submitted`, `approved`,
  `conditional`, `rejected` ou `expired`.
- Les preuves attendues sont les certifications, la capacité déclarée et les
  engagements de délai/qualité adaptés au besoin.
- Un fournisseur ne peut pas approuver sa propre qualification.
- Un contrôle qualité peut être `planned`, `submitted`, `approved`,
  `conditional` ou `rejected`.
- L'expédition est interdite tant qu'un contrôle qualité requis n'est pas
  approuvé.
- Toute non-conformité suit les états `open`, `contained`, `root_cause`,
  `corrective_action`, `verified`, puis `closed`.

## 3 bis. Expertise technique

- Un profil expert doit déclarer une identité, un domaine, des compétences,
  une expérience, un tarif, une disponibilité et des preuves de qualification.
- Un profil n'est publiable comme **qualifié** qu'après contrôle des
  certifications ou références ; la plateforme ne déduit pas la qualification
  du seul rôle `expert`.
- Une mission doit préciser livrables, critères d'acceptation, charge,
  échéance, criticité, SLA de réponse, confidentialité et indicateurs de
  réussite.
- Les SLA de réponse de référence sont de 4 h pour une mission critique,
  24 h pour une mission élevée et 48 h pour une mission normale.
- Une proposition doit détailler méthode, budget, durée, jalons et livrables.
  Après décision acheteur, le tarif, la charge et le périmètre financier sont
  immuables.
- L'acceptation d'une proposition fait passer directement la mission en
  `in_progress` après création du contrat et du premier jalon ; la clôture exige les livrables et
  les critères d'acceptation validés.
- La commission d'expertise de référence est de 17 % du montant engagé. Les
  paiements par jalon ne sont libérés qu'après validation du livrable
  correspondant ou décision de litige auditée.
- Pour le pilote renforcé, l'acceptation crée un contrat d'expertise versionné
  avec un jalon de paiement, une commission calculée et un statut de signature.
  Le cadre juridique affiché est neutre et doit être validé avant usage
  contractuel.

## 4. Commande, paiement et facturation

- La commission plateforme pilote validée est de **17 % du GMV** pour les
  commandes, l'expertise, les capacités et les commandes récurrentes.
- Le montant fournisseur correspond au GMV diminué de la commission, sous
  réserve des frais Stripe et des règles contractuelles à confirmer.
- Une facture ne peut être émise qu'après expédition, livraison ou ouverture
  d'un litige autorisé.
- Les paiements et transitions Stripe sont idempotents par identifiant
  d'événement.
- Les remboursements, retenues et pénalités nécessitent une décision tracée et
  un motif explicite.
- Les délais de paiement affichés par défaut sont de 30 jours après réception ;
  ce délai reste **à confirmer contractuellement** par segment client.

## 5. SLA de référence du pilote

| Situation | Valeur affichée | Statut |
| --- | --- | --- |
| Critique | 4 h | Validé pilote |
| Élevé | 24 h | Validé pilote |
| Normal | 48 h | Validé pilote |
| Réponse capacité | Avant l'échéance du besoin | Référence pilote |
| Garantie litige | 30 jours | Référence commerciale à confirmer |
| Validité d'une proposition | 30 jours | Référence démo à confirmer |
| Diagnostic d'un incident critique | 30 min | Objectif opérationnel |

Les SLA doivent être stockés avec le dossier ou la proposition lorsqu'ils
diffèrent de la valeur par défaut. Ils ne doivent pas être déduits uniquement
du texte affiché dans la vue.

## 6. Exceptions et décisions à valider

Avant ouverture commerciale générale, le pilote doit encore trancher :

- critères minimaux de qualification par procédé et famille de matière ;
- conditions contractuelles de paiement par segment client ;
- éventuels SLA et règles spécifiques par famille de besoin.

## 6 bis. Décisions commerciales validées pour le pilote

Validées le 8 décembre 2026, sous réserve de leur implémentation serveur
versionnée et de leur approbation contractuelle finale :

- pénalité de retard : **0,5 % du GMV par jour**, plafonnée à **10 %** ;
- retenue : uniquement après litige ou non-conformité confirmée, plafonnée à
  **10 % du GMV** ;
- remboursement : décision auditée, plafonnée au montant payé ;
- commission : **17 %** pour commande, expertise, capacité et récurrence ;
- SLA : **4 h critique**, **24 h élevé**, **48 h normal** ;
- offres ex aequo : délai, puis qualité, puis risque ;
- offres hors délai : refus automatique, sauf prolongation tracée par
  l'acheteur ;
- rétention : contrats et factures **10 ans**, preuves opérationnelles
  **5 ans**, audit **10 ans**.

Ces décisions ne doivent pas être considérées comme exécutables dans tous les
parcours tant que les colonnes de criticité et de type d'offre, les politiques
de retenue/remboursement et les règles de rétention documentaire ne sont pas
portées côté serveur.

## 7. Gouvernance

- Toute modification de règle reçoit une nouvelle version et une date
  d'effet.
- Une règle impactant un montant, une transition ou un droit d'accès doit être
  couverte par un test serveur ou pgTAP.
- Une règle commerciale ne doit pas être codée uniquement dans une vue
  frontend.
- Les textes marketing doivent distinguer les garanties contractuelles des
  objectifs de pilote.

## 8. Preuve contractuelle et contexte fiscal

- Une signature de contrat est enregistrée côté serveur avec l'identité du
  signataire, le rôle, la méthode, l'horodatage, la version et l'empreinte
  SHA-256 des termes.
- Un contrat ne peut devenir actif qu'après les deux signatures serveur.
- Le régime fiscal d'une facture est résolu côté serveur avec les deux pays,
  le régime applicable, le taux et la version de la règle fiscale.
- Les régimes actuellement exécutables sont `domestic`,
  `intra_eu_reverse_charge` et `export_zero_rate`.
- Cette preuve applicative ne remplace pas un prestataire de signature
  électronique qualifiée ni une validation fiscale locale.
