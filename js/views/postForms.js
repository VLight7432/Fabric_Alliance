// js/views/postForms.js — Formulaires de publication (MVP)
// Exposé en global car l'app est chargée via <script> (pas de bundler)

(function () {
  const mount = (viewId, html) => {
    const el = document.getElementById(`view-${viewId}`);
    if (!el) return;
    el.innerHTML = `<div class="inner">${html}</div>`;
  };

  const field = (label, id, placeholder = '', type = 'text') => `
    <label class="form-row">
      <div class="form-label">${label}</div>
      <input class="input" id="${id}" type="${type}" placeholder="${placeholder}" />
    </label>
  `;

  const textarea = (label, id, placeholder = '') => `
    <label class="form-row">
      <div class="form-label">${label}</div>
      <textarea class="textarea" id="${id}" rows="4" placeholder="${placeholder}"></textarea>
    </label>
  `;

  const num = (label, id, placeholder = '') => field(label, id, placeholder, 'number');

  const actions = (onSave, onCancelView = 'dashboard') => `
    <div class="form-actions">
      <button class="btn btn-primary" data-form-action="${Utils.safeAttr(onSave)}">${App.state.demoMode ? 'Enregistrer (démo)' : 'Enregistrer'}</button>
      <button class="btn btn-ghost" data-route="${Utils.safeAttr(onCancelView)}">Annuler</button>
    </div>
    <div class="demo-note">${App.state.demoMode
      ? 'Mode démo : les données sont stockées localement dans <code>DB</code>.'
      : 'Mode connecté : les données sont synchronisées avec Supabase.'}</div>
  `;

  const ensureDbArrays = () => {
    window.DB = window.DB || {};
    DB.listings = DB.listings || [];
    DB.capacities = DB.capacities || [];
    DB.needs = DB.needs || [];
    DB.experts = DB.experts || [];
    DB.productionNeeds = DB.productionNeeds || [];
    DB.missions = DB.missions || [];
  };

  const uid = () => `demo-${Date.now()}-${document.querySelectorAll('input, textarea, select').length}`;
  const expertProfileKey = 'industrialflex.expert-profile.v1';
  const expertProfileStorageKey = ownerId => `${expertProfileKey}.${ownerId || 'current'}`;
  const cvDatabase = 'industrialflex-files';
  const cvStoreName = 'expert-cv';
  const openCvStore = () => new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error('IndexedDB indisponible'));
      return;
    }
    const request = window.indexedDB.open(cvDatabase, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(cvStoreName)) request.result.createObjectStore(cvStoreName);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Ouverture du stockage CV impossible'));
  });
  const storeCv = async (ownerId, file) => {
    const database = await openCvStore();
    await new Promise((resolve, reject) => {
      const request = database.transaction(cvStoreName, 'readwrite').objectStore(cvStoreName).put(file, ownerId);
      request.onsuccess = resolve;
      request.onerror = () => reject(request.error || new Error('Enregistrement du CV impossible'));
    });
    database.close();
  };
  const deleteCv = async ownerId => {
    const database = await openCvStore();
    await new Promise((resolve, reject) => {
      const request = database.transaction(cvStoreName, 'readwrite').objectStore(cvStoreName).delete(ownerId);
      request.onsuccess = resolve;
      request.onerror = () => reject(request.error || new Error('Suppression du CV impossible'));
    });
    database.close();
  };
  const listValue = value => Array.isArray(value) ? value.join(', ') : (value || '');

  window.PostForms = {
    renderPostListing() {
      mount('post-listing', `
        <div class="page-header">
          <div class="page-header-left">
            <h1>Publier une annonce</h1>
            <p>Crée une nouvelle annonce marketplace.</p>
          </div>
        </div>

        <div class="card publication-form form-shell publication-form-card">
          <div class="publication-section-title"><span class="step">01</span> Identification et référence</div>
          ${field('Titre', 'pf_listing_title', 'Ex: Pièce usinée aluminium 6061')}
          ${field('Catégorie', 'pf_listing_cat', 'Ex: meca / elec / metal')}
          ${num('Prix (€)', 'pf_listing_price', 'Ex: 120')}
          ${field('Unité', 'pf_listing_unit', 'Ex: unité')}
          ${textarea('Description technique', 'pf_listing_desc', 'Détails, tolérances, délais, conditions de contrôle…')}
          <div class="form-hint">Renseignez une description exploitable par un acheteur industriel. Évitez les formulations commerciales génériques.</div>
          ${actions('PostForms.saveListing()', 'listings')}
        </div>
      `);
    },

    async saveListing() {
      ensureDbArrays();
      const title = document.getElementById('pf_listing_title')?.value?.trim();
      const cat = document.getElementById('pf_listing_cat')?.value?.trim() || 'meca';
      const price = parseFloat(document.getElementById('pf_listing_price')?.value || '0');
      const unit = document.getElementById('pf_listing_unit')?.value?.trim() || 'unité';
      const desc = document.getElementById('pf_listing_desc')?.value?.trim() || '';

      if (!title) {
        Utils.toast('Titre requis');
        return;
      }

      const listing = {
        id: uid(),
        title,
        cat,
        price,
        unit,
        desc,
        supplier: 'Mon entreprise',
        location: 'France',
        rating: 5.0,
        reviews: 0,
        pro: true,
        certified: false,
        views: 0,
        orderCount: 0,
        status: 'pending_review',
        certificationStatus: 'À vérifier',
        specs: [],
        emoji: 'PR'
      };

      try {
        const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
        if (session && typeof SupabaseConfig !== 'undefined' && SupabaseConfig.isConfigured() && typeof API !== 'undefined') {
          const remote = await API.createListing({
            title,
            category: cat,
            description: desc,
            price: Number.isFinite(price) ? price : 0,
            price_unit: unit,
            status: 'pending_review',
          });
          listing.id = remote.id;
          listing.remote = true;
        }
        DB.listings.unshift(listing);
        Utils.toast(listing.remote ? 'Annonce créée et synchronisée.' : 'Annonce créée (démo)');
        Router.navigate('listings');
      } catch (error) {
        Utils.log('error', 'post_forms.create_listing', { message: error?.message || String(error) });
        Utils.toast('L’annonce n’a pas pu être créée.', 'error');
      }
    },

    renderPostCapacity() {
      mount('post-capacity', `
        <div class="page-header">
          <div class="page-header-left">
            <h1>Publier une capacité</h1>
            <p>Décrivez une capacité exploitable, vérifiable et comparable par un acheteur industriel.</p>
          </div>
        </div>

        <div class="card publication-form form-shell publication-form-card">
          <div class="publication-section-title"><span class="step">01</span> Identification de la capacité</div>
          ${field('Titre', 'pf_cap_title', 'Ex: Découpe laser tôle acier')}
          ${field('Process', 'pf_cap_process', 'Ex: découpe laser')}
          ${field('Localisation du site', 'pf_cap_location', 'Ex: Lyon · France')}
          ${field('Enveloppe machine', 'pf_cap_machine', 'Ex: 3000×1500 mm · 5 kW')}
          ${field('Matières acceptées', 'pf_cap_material', 'Ex: acier, aluminium, inox')}
          ${field('Procédés secondaires', 'pf_cap_secondary', 'Ex: pliage, ébavurage')}
          ${field('Tolérance tenue', 'pf_cap_tolerance', 'Ex: ±0,1 mm')}
          <div class="form-grid-2">
            ${field('Volume nominal', 'pf_cap_volume', 'Ex: 2 000 pièces / mois')}
            ${field('Taille de lot minimale', 'pf_cap_lot', 'Ex: 100 pièces')}
          </div>
          <div class="form-grid-2">
            ${field('Délai standard', 'pf_cap_lead', 'Ex: 3 semaines')}
            ${field('Démarrage / date disponible', 'pf_cap_start', '', 'date')}
          </div>
          <label class="form-row">
            <div class="form-label">Disponibilité</div>
            <select class="input" id="pf_cap_avail">
              <option value="high">Disponible immédiatement</option>
              <option value="medium">Sous 2 semaines</option>
              <option value="low">Sous 3 semaines</option>
              <option value="unavailable">Capacité indisponible</option>
            </select>
          </label>
          <div class="publication-section-title publication-section-spaced"><span class="step">02</span> Qualité et qualification</div>
          ${field('Certifications / habilitations', 'pf_cap_certif', 'Ex: ISO 9001, EN 1090')}
          <label class="form-row">
            <div class="form-label">Statut de qualification</div>
            <select class="input" id="pf_cap_qualification">
              <option value="à qualifier">À qualifier</option>
              <option value="en revue">Preuves en revue</option>
              <option value="qualifié">Qualifié</option>
              <option value="qualifié sous réserve">Qualifié sous réserve</option>
            </select>
          </label>
          ${field('Contrôles disponibles', 'pf_cap_quality', 'Ex: contrôle dimensionnel, matière 3.1, premier article')}
          ${field('Traçabilité / enregistrements', 'pf_cap_traceability', 'Ex: numéro de lot, rapport de contrôle, archivage 10 ans')}
          <label class="form-row"><div class="form-label">Références / pièces jointes</div><input class="input" id="pf_cap_documents" placeholder="Ex: fiche process, certificat, dossier de capacité"></label>
          <div class="publication-section-title publication-section-spaced"><span class="step">03</span> Achats responsables et risques</div>
          ${field('Environnement', 'pf_cap_environment', 'Ex: ISO 14001, tri déchets, matière recyclée')}
          ${field('Santé-sécurité', 'pf_cap_safety', 'Ex: ISO 45001, habilitations, prévention risques')}
          ${field('Conditions commerciales', 'pf_cap_price', 'Ex: sur devis · MOQ 100 pièces · incoterm')}
          ${textarea('Description technique', 'pf_cap_desc', 'Dimensions, moyens, limites, contrôles et cas d’usage…')}
          <div class="form-hint">Une capacité marquée « qualifiée » doit pouvoir être justifiée par des preuves. Les informations servent à la comparaison des candidats et à la maîtrise des achats.</div>
          ${actions('PostForms.saveCapacity()', 'capacity')}
        </div>
      `);
    },

    async saveCapacity() {
      ensureDbArrays();
      const title = document.getElementById('pf_cap_title')?.value?.trim();
      const process = document.getElementById('pf_cap_process')?.value?.trim();
      const machine = document.getElementById('pf_cap_machine')?.value?.trim() || '';
      const location = document.getElementById('pf_cap_location')?.value?.trim() || 'France';
      const material = document.getElementById('pf_cap_material')?.value?.trim();
      const secondary = document.getElementById('pf_cap_secondary')?.value?.split(',').map(value => value.trim()).filter(Boolean) || [];
      const tolerance = document.getElementById('pf_cap_tolerance')?.value?.trim() || '';
      const volume = document.getElementById('pf_cap_volume')?.value?.trim();
      const minimumLot = document.getElementById('pf_cap_lot')?.value?.trim() || '';
      const leadTime = document.getElementById('pf_cap_lead')?.value?.trim() || '';
      const availableFrom = document.getElementById('pf_cap_start')?.value || '';
      const availability = document.getElementById('pf_cap_avail')?.value?.trim() || 'immediate';
      const certif = document.getElementById('pf_cap_certif')?.value?.trim();
      const qualificationStatus = document.getElementById('pf_cap_qualification')?.value?.trim() || 'à qualifier';
      const qualityControls = document.getElementById('pf_cap_quality')?.value?.trim() || '';
      const traceability = document.getElementById('pf_cap_traceability')?.value?.trim() || '';
      const environment = document.getElementById('pf_cap_environment')?.value?.trim() || '';
      const safety = document.getElementById('pf_cap_safety')?.value?.trim() || '';
      const priceRange = document.getElementById('pf_cap_price')?.value?.trim() || 'Sur devis';
      const description = document.getElementById('pf_cap_desc')?.value?.trim() || '';
      const documents = document.getElementById('pf_cap_documents')?.value?.split(',').map(value => value.trim()).filter(Boolean) || [];

      if (!title || !process || !material || !volume) {
        Utils.toast('Titre, procédé, matières et volume sont requis', 'error');
        return;
      }
      if (qualificationStatus === 'qualifié' && (!certif || !documents.length)) {
        Utils.toast('Une capacité qualifiée doit fournir au moins une certification et une preuve documentaire.', 'error');
        return;
      }

      const capacity = {
        id: uid(),
        title,
        process,
        processes: [process, ...secondary],
        machine,
        location,
        secondaryOperations: secondary,
        availability,
        availableFrom,
        material: material ? material.split(',').map(value => value.trim()).filter(Boolean) : [],
        materials: material ? material.split(',').map(value => value.trim()).filter(Boolean) : [],
        tolerance,
        volume,
        minimumLot,
        leadTime,
        monthlyVolume: window.CapacityFeasibility ? window.CapacityFeasibility.number(volume) : null,
        certif: certif || 'À qualifier',
        certifications: certif ? certif.split(',').map(value => value.trim()).filter(Boolean) : [],
        qualificationStatus,
        qualityControls,
        traceability,
        environment,
        safety,
        priceRange,
        documents,
        description,
        supplier: 'Mon atelier',
        location,
        emoji: 'CP'
      };

      try {
        const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
        if (session && typeof SupabaseConfig !== 'undefined' && SupabaseConfig.isConfigured() && typeof API !== 'undefined') {
          const remote = await API.createCapacity({
            title,
            process,
            machine,
            emoji: capacity.emoji,
            description,
            materials: capacity.materials,
            max_dimensions: machine,
            monthly_volume: volume,
            price_range: priceRange,
            certification: certif || null,
            availability: {
              high: 'immediate',
              medium: 'two_weeks',
              low: 'one_month',
              unavailable: 'unavailable',
            }[availability] || 'immediate',
            status: 'active',
            specs: {
              location,
              secondaryOperations: secondary,
              tolerance,
              minimumLot,
              leadTime,
              availableFrom,
              qualificationStatus,
              qualityControls,
              traceability,
              environment,
              safety,
              documents,
            },
          });
          capacity.id = remote.id;
          capacity.remote = true;
        }
        DB.capacities.unshift(capacity);
        Utils.toast(capacity.remote ? 'Capacité publiée et synchronisée.' : 'Capacité publiée (démo)');
        Router.navigate('capacity');
      } catch (error) {
        Utils.log('error', 'post_forms.create_capacity', { message: error?.message || String(error) });
        Utils.toast('La capacité n’a pas pu être publiée.', 'error');
      }
    },

    renderPostNeed() {
      mount('post-need', `
        <div class="page-header">
          <div class="page-header-left">
            <h1>Déposer un besoin</h1>
            <p>Décris un besoin de production pour recevoir des propositions.</p>
          </div>
        </div>

        <div class="card publication-form form-shell publication-form-card">
          <div class="publication-section-title"><span class="step">01</span> Besoin technique et échéance</div>
          ${field('Titre', 'pf_need_title', 'Ex: Série de 200 pièces CNC')}
          ${field('Process', 'pf_need_process', 'Ex: tournage / fraisage')}
          ${field('Matière / nuance', 'pf_need_material', 'Ex: inox 316L')}
          ${field('Quantité / lots', 'pf_need_quantity', 'Ex: 500 pièces en 3 lots')}
          <div class="form-grid-2">${num('Quantité totale', 'pf_need_quantity_total', 'Ex: 1200')}${num('Nombre de lots', 'pf_need_lots', 'Ex: 3')}</div>
          <div class="form-grid-2">${num('Taille d’un lot', 'pf_need_lot_size', 'Ex: 400')}${field('Tolérance', 'pf_need_tolerance', 'Ex: ±0,2 mm')}</div>
          <div class="form-grid-2">${field('Premier lot attendu', 'pf_need_first_lot', '2027-01-04', 'date')}${num('Délai global (semaines)', 'pf_need_global_lead', 'Ex: 8')}</div>
          ${field('Certification requise', 'pf_need_certification', 'Ex: certificat matière 3.1')}
          ${field('Contrôle qualité', 'pf_need_quality', 'Ex: rapport dimensionnel + certificat matière')}
          ${field('Opérations secondaires', 'pf_need_secondary', 'Ex: pliage, ébavurage')}
          ${field('Échéance', 'pf_need_deadline', 'Ex: 15/04/2026', 'date')}
          ${field('Budget cible (€ HT)', 'pf_need_budget', 'Ex: 10000', 'number')}
          ${field('Urgence', 'pf_need_urg', 'urgent | standard | flexible')}
          ${textarea('Description', 'pf_need_desc', 'Matière, tolérances, délais…')}
          <div class="publication-section-title publication-section-spaced"><span class="step">02</span> Dossier de consultation</div>
          <label class="form-row"><div class="form-label">Version du besoin</div><input class="input" id="pf_need_version" value="V1.0" aria-label="Version du besoin"></label>
          <label class="form-row"><div class="form-label">Pièces disponibles</div><input class="input" id="pf_need_documents" placeholder="Ex: plan, nomenclature, cahier des charges"></label>
          ${actions('PostForms.saveNeed()', 'capacity')}
        </div>
      `);
    },

    async saveNeed() {
      ensureDbArrays();
      const title = document.getElementById('pf_need_title')?.value?.trim();
      const process = document.getElementById('pf_need_process')?.value?.trim();
      const material = document.getElementById('pf_need_material')?.value?.trim();
      const quantity = document.getElementById('pf_need_quantity')?.value?.trim();
      const quantityTotal = parseFloat(document.getElementById('pf_need_quantity_total')?.value || '0');
      const lotCount = parseInt(document.getElementById('pf_need_lots')?.value || '0', 10);
      const lotSize = parseInt(document.getElementById('pf_need_lot_size')?.value || '0', 10);
      const tolerance = document.getElementById('pf_need_tolerance')?.value?.trim() || '';
      const firstLotDate = document.getElementById('pf_need_first_lot')?.value || '';
      const globalLeadTimeWeeks = parseInt(document.getElementById('pf_need_global_lead')?.value || '0', 10);
      const certification = document.getElementById('pf_need_certification')?.value?.trim() || '';
      const qualityControl = document.getElementById('pf_need_quality')?.value?.trim() || '';
      const secondaryOperations = document.getElementById('pf_need_secondary')?.value?.split(',').map(value => value.trim()).filter(Boolean) || [];
      const deadline = document.getElementById('pf_need_deadline')?.value;
      const budgetVal = parseFloat(document.getElementById('pf_need_budget')?.value || '0');
      const urgency = document.getElementById('pf_need_urg')?.value?.trim() || 'standard';
      const description = document.getElementById('pf_need_desc')?.value?.trim() || '';
      const version = document.getElementById('pf_need_version')?.value?.trim() || 'V1.0';
      const documents = document.getElementById('pf_need_documents')?.value?.split(',').map(value => value.trim()).filter(Boolean) || [];

      if (!title || !process || !material || !quantityTotal || !lotCount || !lotSize || !firstLotDate || !tolerance) {
        Utils.toast('Titre, procédé, matière, quantités/lots, premier lot et tolérance sont requis', 'error');
        return;
      }

      const need = {
        id: uid(),
        title,
        process,
        material: material || 'À préciser',
        quantity: quantity || 'À préciser',
        quantityTotal, lotCount, lotSize, tolerance, toleranceMm: window.CapacityFeasibility ? window.CapacityFeasibility.number(tolerance) : null,
        firstLotDate, globalLeadTimeWeeks, certifications: certification ? [certification] : [],
        certificationRequired: certification, qualityControl, secondaryOperations,
        deadline: deadline || 'À définir',
        budget: budgetVal ? `${budgetVal.toLocaleString('fr-FR')} €` : 'Sur devis',
        budgetVal,
        urgency,
        version,
        documents,
        desc: description || 'Besoin à qualifier avec le fournisseur.',
        proposals: 0,
        tags: [process, material].filter(Boolean),
        buyer: 'Mon entreprise',
        emoji: 'BN',
        consultationContext: {
          id: `RFQ-${new Date().getFullYear()}-${String(DB.productionNeeds.length + 1).padStart(3, '0')}`,
          status: 'published',
          nextAction: 'Qualifier les réponses et confirmer le besoin',
          closingAt: deadline || null,
        },
      };
      try {
        const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
        if (session && typeof SupabaseConfig !== 'undefined' && SupabaseConfig.isConfigured() && typeof API !== 'undefined') {
          const remote = await API.createProductionNeed({
            title,
            process,
            material,
            quantity,
            description: description || null,
            budget_min: budgetVal || null,
            budget_max: budgetVal || null,
            deadline: deadline || null,
            urgency: ['urgent', 'standard', 'flexible'].includes(urgency) ? urgency : 'standard',
            tags: [process, material, ...secondaryOperations].filter(Boolean),
            emoji: 'BN',
            requirements: {
              quantityTotal,
              lotCount,
              lotSize,
              tolerance,
              firstLotDate,
              globalLeadTimeWeeks,
              certification,
              qualityControl,
              secondaryOperations,
              version,
              documents,
            },
          });
          need.id = remote.id;
          need.remote = true;
        }
        DB.productionNeeds.unshift(need);
        Utils.toast(need.remote ? 'Besoin créé et synchronisé.' : 'Besoin créé (démo)');
        Router.navigate('capacity');
      } catch (error) {
        Utils.log('error', 'post_forms.create_need', { message: error?.message || String(error) });
        Utils.toast('Le besoin n’a pas pu être créé.', 'error');
      }
    },

    renderPostMission() {
      mount('post-mission', `
        <div class="page-header">
          <div class="page-header-left">
            <h1>Publier une mission d'expertise</h1>
            <p>Rédigez un brief exploitable pour recevoir des propositions comparables et sécuriser l’intervention.</p>
          </div>
        </div>
        <div class="card publication-form form-shell publication-form-card">
          <div class="publication-section-title"><span class="step">01</span> Positionnement et qualification</div>
          <div class="section-divider">Cadrage de la mission</div>
          ${field('Objet de la mission', 'pf_mission_title', 'Ex: Analyse de défaillance d’un roulement')}
          ${field('Domaine', 'pf_mission_domain', 'Ex: Mécanique / Qualité')}
          ${field('Compétences recherchées', 'pf_mission_skills', 'Ex: AMDEC, tribologie, rapport 8D')}
          ${textarea('Livrables attendus', 'pf_mission_deliverables', 'Ex: rapport de cause racine, plan d’action, réunion de restitution')}
          ${textarea('Critères d’acceptation', 'pf_mission_acceptance', 'Ex: rapport sous 10 jours, données sourcées, réunion de restitution avec l’équipe maintenance')}
          ${textarea('Contexte et contraintes', 'pf_mission_desc', 'Décrivez les symptômes, les données disponibles et les contraintes d’accès…')}
          <div class="section-divider publication-section-spaced">Organisation et engagement</div>
          <div class="form-grid-2">
            ${field('Budget cible (€ HT)', 'pf_mission_budget', 'Ex: 5000', 'number')}
            ${field('Charge estimée (jours)', 'pf_mission_days', 'Ex: 5', 'number')}
            ${field('Échéance de remise', 'pf_mission_deadline', '', 'date')}
            ${field('Lieu / site', 'pf_mission_location', 'Ex: Clermont-Ferrand / distanciel')}
          </div>
          <label class="form-row">
            <div class="form-label">Mode d’intervention</div>
            <select class="input" id="pf_mission_mode">
              <option value="hybrid">Hybride</option>
              <option value="onsite">Sur site</option>
              <option value="remote">À distance</option>
            </select>
          </label>
          <label class="form-row">
            <div class="form-label">Confidentialité</div>
            <select class="input" id="pf_mission_confidentiality">
              <option value="nda_required">NDA requis avant accès aux données</option>
              <option value="confidential">Données confidentielles, NDA à prévoir</option>
              <option value="standard">Pas de contrainte particulière</option>
            </select>
          </label>
          <label class="form-row">
            <div class="form-label">Criticité / SLA de réponse</div>
            <select class="input" id="pf_mission_criticality">
              <option value="normal">Normale · réponse sous 48 h</option>
              <option value="high">Élevée · réponse sous 24 h</option>
              <option value="critical">Critique · réponse sous 4 h</option>
            </select>
          </label>
          ${textarea('Indicateurs de réussite', 'pf_mission_success_metrics', 'Ex: cause racine démontrée, plan d’action validé, restitution aux équipes')}
          <label class="form-row">
            <div class="form-label">Paiement</div>
            <select class="input" id="pf_mission_payment">
              <option value="completion">À la livraison des livrables</option>
              <option value="milestones">Par jalons validés</option>
              <option value="monthly">Mensuel selon avancement</option>
            </select>
          </label>
          <label class="form-row">
            <div class="form-label">Pièces disponibles</div>
            <input class="input" id="pf_mission_documents" placeholder="Ex: rapport maintenance, photos, plans, historiques machine">
          </label>
          ${actions('PostForms.saveMission()', 'expertise')}
        </div>
      `);
    },

    async saveMission() {
      ensureDbArrays();
      const title = document.getElementById('pf_mission_title')?.value?.trim();
      const domain = document.getElementById('pf_mission_domain')?.value?.trim();
      const skills = document.getElementById('pf_mission_skills')?.value?.split(',').map(value => value.trim()).filter(Boolean) || [];
      const budgetVal = parseFloat(document.getElementById('pf_mission_budget')?.value || '0');
      const estimatedDays = parseFloat(document.getElementById('pf_mission_days')?.value || '0');
      const deadline = document.getElementById('pf_mission_deadline')?.value || 'À définir';
      const deliverables = document.getElementById('pf_mission_deliverables')?.value?.trim() || '';
      const acceptanceCriteria = document.getElementById('pf_mission_acceptance')?.value?.trim() || '';
      const desc = document.getElementById('pf_mission_desc')?.value?.trim() || '';
      const location = document.getElementById('pf_mission_location')?.value?.trim() || 'À définir';
      const mode = document.getElementById('pf_mission_mode')?.value || 'hybrid';
      const confidentiality = document.getElementById('pf_mission_confidentiality')?.value || 'nda_required';
      const criticality = document.getElementById('pf_mission_criticality')?.value || 'normal';
      const successMetrics = document.getElementById('pf_mission_success_metrics')?.value?.trim() || '';
      const paymentMilestones = document.getElementById('pf_mission_payment')?.value || 'completion';
      const documents = document.getElementById('pf_mission_documents')?.value?.split(',').map(value => value.trim()).filter(Boolean) || [];

      if (!title || !domain || !deliverables || !acceptanceCriteria || !budgetVal || !estimatedDays) {
        Utils.toast('Objet, domaine, livrables, critères, budget et charge sont requis');
        return;
      }

      const mission = {
        id: uid(),
        title,
        company: 'Mon entreprise',
        location,
        domain,
        skills,
        budget: budgetVal ? `${budgetVal.toLocaleString('fr-FR')} €` : 'Sur devis',
        budgetVal,
        estimatedDays,
        deadline,
        mode,
        confidentiality,
        criticality,
        slaHours: { critical: 4, high: 24, normal: 48 }[criticality],
        successMetrics,
        paymentMilestones,
        documents,
        acceptanceCriteria,
        urgency: 'standard',
        proposals: 0,
        deliverables,
        desc: desc || 'Contexte à préciser avec l’expert.',
        consultationContext: {
          id: `MIS-${new Date().getFullYear()}-${String(DB.missions.length + 1).padStart(3, '0')}`,
          status: 'published',
          nextAction: 'Qualifier les réponses et cadrer les livrables',
          closingAt: deadline === 'À définir' ? null : deadline,
        },
      };

      try {
        const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
        if (session && typeof SupabaseConfig !== 'undefined' && SupabaseConfig.isConfigured() && typeof API !== 'undefined') {
          const remote = await API.createMission({
            title,
            domain,
            description: desc || 'Contexte à préciser avec l’expert.',
            skills_needed: skills,
            budget_min: Math.round(budgetVal * 100),
            budget_max: Math.round(budgetVal * 100),
            deadline: deadline === 'À définir' ? null : deadline,
            urgency: 'standard',
            details: {
              location,
              mode,
              confidentiality,
              criticality,
              slaHours: { critical: 4, high: 24, normal: 48 }[criticality],
              successMetrics,
              paymentMilestones,
              documents,
              acceptanceCriteria,
              deliverables,
              estimatedDays,
            },
          });
          mission.id = remote.id;
          mission.remote = true;
        }
        DB.missions.unshift(mission);
        Utils.toast(mission.remote ? 'Mission publiée et synchronisée.' : 'Mission publiée (démo)');
        Router.navigate('expertise');
      } catch (error) {
        Utils.log('error', 'post_forms.create_mission', { message: error?.message || String(error) });
        Utils.toast('La mission n’a pas pu être publiée.', 'error');
      }
    },

    renderPostExpert() {
      ensureDbArrays();
      const account = DemoStore.account();
      let profile = DB.experts.find(expert => expert.ownerId === account.id);
      const stored = window.localStorage.getItem(expertProfileStorageKey(account.id));
      if (stored) {
        try {
          profile = { ...(profile || {}), ...JSON.parse(stored) };
        } catch (error) {
          Utils.log('error', 'post_forms.parse_expert_profile', { message: error?.message || String(error) });
        }
      }
      profile ||= {};
      this.pendingCv = profile.cv || null;
      mount('post-expert', `
        <div class="page-header">
          <div class="page-header-left">
            <h1>Créer / mettre à jour mon profil expert</h1>
            <p>Présentez une expertise vérifiable et exploitable par un donneur d’ordre industriel.</p>
          </div>
          <span class="badge ${profile.qualificationStatus === 'qualified' ? 'badge-green' : 'badge-orange'}">${profile.qualificationStatus === 'qualified' ? 'Profil qualifié' : 'Qualification à compléter'}</span>
        </div>

        <div class="card form-shell publication-form-card">
          <div class="publication-section-title"><span class="step">01</span> Identité et positionnement</div>
          ${fieldWithValue('Nom affiché', 'pf_exp_name', 'Ex: Sophie Martin', profile.name || account.name || '')}
          ${fieldWithValue('Titre', 'pf_exp_title', 'Ex: Expert industrialisation', profile.title || '')}
          ${fieldWithValue('Domaines', 'pf_exp_domain', 'Ex: usinage, qualité, supply chain', listValue(profile.domains || profile.domain))}
          ${fieldWithValue('Compétences clés', 'pf_exp_skills', 'Ex: AMDEC, 8D, audit fournisseur', listValue(profile.skills))}
          <div class="form-grid-2">
            ${numWithValue('Expérience (années)', 'pf_exp_experience', 'Ex: 12', profile.experienceYears || '')}
            ${numWithValue('TJM (€)', 'pf_exp_rate', 'Ex: 900', profile.rate || '')}
          </div>
          ${fieldWithValue('Localisation', 'pf_exp_location', 'Ex: Lyon · France', profile.location || 'France')}
          <div class="publication-section-title publication-section-spaced"><span class="step">02</span> Preuves et modalités</div>
          ${fieldWithValue('Certifications / habilitations', 'pf_exp_certifications', 'Ex: ISO 9001, IATF 16949, auditeur interne', listValue(profile.certif))}
          ${fieldWithValue('Références clients ou secteurs', 'pf_exp_references', 'Ex: automobile, aéronautique, PME industrielles', listValue(profile.references))}
          <label class="form-row">
            <div class="form-label">CV / dossier de compétences</div>
            <input class="input" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" data-expert-cv>
            <small class="form-hint">${profile.cv ? `Fichier actuel : ${Utils.safeText(profile.cv.name)} · ${Math.round(profile.cv.size / 1024)} Ko` : 'Formats acceptés : PDF ou DOCX · 10 Mo maximum'}</small>
            ${profile.cv ? '<button type="button" class="btn btn-ghost btn-sm" data-form-action="PostForms.removeCv()">Supprimer le CV</button>' : ''}
          </label>
          <div class="form-grid-2">
            <label class="form-row"><div class="form-label">Disponibilité</div><select class="input" id="pf_exp_availability">
              <option value="available" ${profile.available !== false ? 'selected' : ''}>Disponible</option>
              <option value="limited" ${profile.availability === 'limited' ? 'selected' : ''}>Disponibilité limitée</option>
              <option value="unavailable" ${profile.available === false && profile.availability !== 'limited' ? 'selected' : ''}>Indisponible</option>
            </select></label>
            <label class="form-row"><div class="form-label">Modalités</div><select class="input" id="pf_exp_modes">
              <option value="hybrid" ${profile.interventionMode === 'hybrid' ? 'selected' : ''}>Hybride</option>
              <option value="onsite" ${profile.interventionMode === 'onsite' ? 'selected' : ''}>Sur site</option>
              <option value="remote" ${profile.interventionMode === 'remote' ? 'selected' : ''}>À distance</option>
            </select></label>
          </div>
          ${textareaWithValue('Présentation', 'pf_exp_bio', 'Décrivez votre expérience, votre méthode et les résultats obtenus…', profile.desc || profile.bio || '')}
          ${textareaWithValue('Périmètre de confidentialité', 'pf_exp_confidentiality', 'Ex: NDA requis avant accès aux données sensibles.', profile.confidentiality || '')}
          <div class="form-hint">Les certifications, références et compétences servent à la qualification du profil. Elles peuvent faire l’objet d’une demande de preuve par l’acheteur.</div>
          ${actions('PostForms.saveExpert()', 'expertise')}
        </div>
      `);
      if (typeof SupabaseConfig !== 'undefined' && SupabaseConfig.isConfigured() && this.remoteHydratedOwner !== account.id) {
        this.hydrateRemoteExpertProfile(account.id);
      }
    },

    async saveExpert() {
      ensureDbArrays();
      const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
      const demoAccount = DemoStore.account();
      const metadata = session?.user?.user_metadata || {};
      const account = session
        ? {
          id: session.user.id,
          name: [metadata.first_name, metadata.last_name].filter(Boolean).join(' ') || session.user.email || demoAccount.name,
          company: metadata.company || demoAccount.company,
        }
        : demoAccount;
      const name = document.getElementById('pf_exp_name')?.value?.trim() || account.name || 'Mon atelier';
      const title = document.getElementById('pf_exp_title')?.value?.trim();
      const domains = splitList('pf_exp_domain');
      const skills = splitList('pf_exp_skills');
      const dailyRate = parseFloat(document.getElementById('pf_exp_rate')?.value || '0');
      const experienceYears = parseInt(document.getElementById('pf_exp_experience')?.value || '0', 10);
      const certifications = splitList('pf_exp_certifications');
      const references = splitList('pf_exp_references');
      const location = document.getElementById('pf_exp_location')?.value?.trim() || 'France';
      const availability = document.getElementById('pf_exp_availability')?.value || 'available';
      const interventionMode = document.getElementById('pf_exp_modes')?.value || 'hybrid';
      const bio = document.getElementById('pf_exp_bio')?.value?.trim() || '';
      const confidentiality = document.getElementById('pf_exp_confidentiality')?.value?.trim() || '';

      if (!name || !title || !domains.length || !skills.length) {
        Utils.toast('Nom, titre, domaine et compétences sont requis', 'error');
        return;
      }

      const existing = DB.experts.find(expert => expert.ownerId === account.id);
      const profile = {
        ...(existing || {}),
        id: existing?.id || uid(),
        ownerId: account.id,
        emoji: 'EX',
        name,
        title,
        company: account.company || 'Mon entreprise',
        location,
        experience: experienceYears ? `${experienceYears} ans` : 'À préciser',
        experienceYears,
        rating: 5.0,
        reviews: existing?.reviews || 0,
        rate: dailyRate || 0,
        rateUnit: 'jour',
        available: availability === 'available',
        availability,
        availText: availability === 'available' ? 'Disponible' : availability === 'limited' ? 'Disponibilité limitée' : 'Indisponible',
        certif: certifications,
        certifications,
        references,
        desc: bio || 'Présentation à compléter.',
        bio,
        skills,
        domains,
        interventionMode,
        confidentiality,
        cv: this.pendingCv || existing?.cv || null,
        qualificationStatus: certifications.length ? 'pending_review' : 'incomplete',
        verified: false,
        missions: existing?.missions || 0,
        reviews_list: existing?.reviews_list || [],
        updatedAt: new Date().toISOString(),
      };
      try {
        if (session && typeof SupabaseConfig !== 'undefined' && SupabaseConfig.isConfigured() && typeof API !== 'undefined') {
          const remote = await API.upsertExpertCatalog({
            title,
            domain: domains[0],
            skills,
            certifications,
            experience_years: experienceYears || null,
            daily_rate_cents: Math.round((dailyRate || 0) * 100),
            availability,
            bio,
            domains,
            verified: false,
          });
          profile.id = remote.id;
          profile.remote = true;
        }
        if (existing) Object.assign(existing, profile);
        else DB.experts.unshift(profile);
        window.localStorage.setItem(expertProfileStorageKey(account.id), JSON.stringify(profile));
        Utils.toast(profile.remote ? 'Profil expert synchronisé.' : (existing ? 'Profil expert mis à jour (démo)' : 'Profil expert créé (démo)'));
        Router.navigate('expertise');
      } catch (error) {
        Utils.log('error', 'post_forms.create_expert_profile', { message: error?.message || String(error) });
        Utils.toast('Le profil expert n’a pas pu être publié.', 'error');
      }
    },

    async handleCvChange(file) {
      if (!file) return;
      const validType = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'].includes(file.type)
        || /\.(pdf|docx)$/i.test(file.name);
      if (!validType) {
        Utils.toast('Le CV doit être au format PDF ou DOCX.', 'error');
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        Utils.toast('Le CV ne doit pas dépasser 10 Mo.', 'error');
        return;
      }
      try {
        let remoteCv = null;
        const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
        const ownerId = session?.user?.id || DemoStore.account().id;
        if (session && typeof SupabaseConfig !== 'undefined' && SupabaseConfig.isConfigured() && typeof API !== 'undefined') {
          const remote = await API.uploadExpertCv(file);
          remoteCv = {
            name: remote.cv_name,
            size: remote.cv_size,
            type: remote.cv_type,
            storagePath: remote.cv_path,
            uploadedAt: remote.cv_uploaded_at,
          };
        } else {
          await storeCv(ownerId, file);
        }
        this.pendingCv = {
          name: file.name,
          size: file.size,
          type: file.type || 'application/octet-stream',
          ...(remoteCv || {}),
          uploadedAt: new Date().toISOString(),
        };
        Utils.toast('CV chargé. Enregistrez le profil pour confirmer.');
      } catch (error) {
        Utils.log('error', 'post_forms.load_cv', { message: error?.message || String(error) });
        Utils.toast('Le CV n’a pas pu être stocké.', 'error');
      }
    },

    async removeCv() {
      try {
        const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
        const ownerId = session?.user?.id || DemoStore.account().id;
        if (session && this.pendingCv?.storagePath && typeof SupabaseConfig !== 'undefined' && SupabaseConfig.isConfigured() && typeof API !== 'undefined') {
          await API.deleteExpertCv(this.pendingCv.storagePath);
        } else {
          await deleteCv(ownerId);
        }
        this.pendingCv = null;
        const profile = DB.experts.find(expert => expert.ownerId === ownerId);
        if (profile) {
          profile.cv = null;
          window.localStorage.setItem(expertProfileStorageKey(ownerId), JSON.stringify(profile));
        }
        this.renderPostExpert();
        Utils.toast('CV supprimé.');
      } catch (error) {
        Utils.log('error', 'post_forms.delete_cv', { message: error?.message || String(error) });
        Utils.toast('Le CV n’a pas pu être supprimé.', 'error');
      }
    },

    async hydrateRemoteExpertProfile(ownerId) {
      this.remoteHydratedOwner = ownerId;
      try {
        const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
        if (!session) return;
        const remote = await API.getExpertProfile();
        if (!remote?.cv_path) return;
        const cv = {
          name: remote.cv_name,
          size: remote.cv_size,
          type: remote.cv_type,
          storagePath: remote.cv_path,
          uploadedAt: remote.cv_uploaded_at,
        };
        const profile = DB.experts.find(expert => expert.ownerId === ownerId);
        if (profile) profile.cv = cv;
        window.localStorage.setItem(expertProfileStorageKey(ownerId), JSON.stringify({ ...(profile || {}), cv }));
        this.pendingCv = cv;
        this.renderPostExpert();
      } catch (error) {
        Utils.log('error', 'post_forms.load_remote_cv', { message: error?.message || String(error) });
      }
    }
  };

  const fieldWithValue = (label, id, placeholder, value, type = 'text') => `
    <label class="form-row"><div class="form-label">${label}</div>
      <input class="input" id="${id}" type="${type}" placeholder="${placeholder}" value="${Utils.safeAttr(value)}">
    </label>`;
  const numWithValue = (label, id, placeholder, value) => fieldWithValue(label, id, placeholder, value, 'number');
  const textareaWithValue = (label, id, placeholder, value) => `
    <label class="form-row"><div class="form-label">${label}</div>
      <textarea class="textarea" id="${id}" rows="4" placeholder="${placeholder}">${Utils.safeText(value)}</textarea>
    </label>`;
  const splitList = id => (document.getElementById(id)?.value || '').split(',').map(value => value.trim()).filter(Boolean);
})();
