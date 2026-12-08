// Référentiels applicables au parcours achats et qualification fournisseur.

const QualityFrameworks = {
  definitions: [
    { id: 'iso9001', label: 'ISO 9001', short: 'Qualité', purpose: 'Maîtrise des exigences, qualification, contrôles et amélioration.',
      controls: ['Besoin et critères versionnés', 'Fournisseur qualifié avant engagement', 'Contrôle produit ou service', 'Écarts et actions correctives'] },
    { id: 'iso20400', label: 'ISO 20400', short: 'Achats responsables', purpose: 'Critères économiques, sociaux, environnementaux et éthiques.',
      controls: ['Critères responsables définis dans le besoin', 'Risques sociaux et environnementaux évalués', 'Décision fondée sur le coût global'] },
    { id: 'iso19011', label: 'ISO 19011', short: 'Audits', purpose: 'Méthode d’audit, constats, preuves et plans d’actions.',
      controls: ['Plan et périmètre d’audit définis', 'Preuves et constats enregistrés', 'Actions de suivi clôturées'] },
    { id: 'iso14001', label: 'ISO 14001', short: 'Environnement', purpose: 'Impacts environnementaux, déchets, énergie et transport.',
      controls: ['Impacts environnementaux du fournisseur évalués', 'Exigences déchets et matières tracées'] },
    { id: 'iso45001', label: 'ISO 45001', short: 'Santé-sécurité', purpose: 'Risques atelier, habilitations et prévention.',
      controls: ['Risques santé-sécurité identifiés', 'Habilitations et prévention vérifiées'] },
    { id: 'iso27001', label: 'ISO 27001', short: 'Information', purpose: 'Accès, confidentialité, documents et traçabilité numérique.',
      controls: ['Accès aux dossiers limités aux parties autorisées', 'Documents et événements audités'] },
    { id: 'iso37001', label: 'ISO 37001', short: 'Anti-corruption', purpose: 'Conflits d’intérêts, cadeaux et décisions d’attribution.',
      controls: ['Conflits d’intérêts déclarés', 'Décision d’attribution justifiée'] },
    { id: 'rgpd', label: 'RGPD', short: 'Données personnelles', purpose: 'Minimisation, accès et conservation des profils candidats.',
      controls: ['Finalité et durée de conservation définies', 'Accès et suppression maîtrisés'] },
  ],
  defaults: ['iso9001', 'iso20400', 'iso19011', 'iso27001', 'rgpd'],

  active(preferences = {}) {
    const ids = Array.isArray(preferences.activeFrameworks)
      ? preferences.activeFrameworks
      : this.defaults;
    return this.definitions.filter(item => ids.includes(item.id));
  },

  byId(id) {
    return this.definitions.find(item => item.id === id);
  },
};

window.QualityFrameworks = QualityFrameworks;
