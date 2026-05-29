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
    <div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap">
      <button class="btn btn-primary" onclick="${onSave}">Enregistrer (démo)</button>
      <button class="btn btn-ghost" onclick="Router.navigate('${onCancelView}')">Annuler</button>
    </div>
    <div style="margin-top:10px;color:var(--text3);font-size:12px">
      Mode démo : les données sont stockées localement dans <code>DB</code>.
    </div>
  `;

  const ensureDbArrays = () => {
    window.DB = window.DB || {};
    DB.listings = DB.listings || [];
    DB.capacities = DB.capacities || [];
    DB.needs = DB.needs || [];
    DB.experts = DB.experts || [];
  };

  const uid = () => (crypto?.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));

  window.PostForms = {
    renderPostListing() {
      mount('post-listing', `
        <div class="page-header">
          <div class="page-header-left">
            <h1>Publier une annonce</h1>
            <p>Crée une nouvelle annonce marketplace.</p>
          </div>
        </div>

        <div class="card" style="padding:16px">
          ${field('Titre', 'pf_listing_title', 'Ex: Pièce usinée aluminium 6061')}
          ${field('Catégorie', 'pf_listing_cat', 'Ex: meca / elec / metal')}
          ${num('Prix (€)', 'pf_listing_price', 'Ex: 120')}
          ${field('Unité', 'pf_listing_unit', 'Ex: unité')}
          ${textarea('Description', 'pf_listing_desc', 'Détails, tolérances, délais…')}
          ${actions('PostForms.saveListing()', 'listings')}
        </div>
      `);
    },

    saveListing() {
      ensureDbArrays();
      const title = document.getElementById('pf_listing_title')?.value?.trim();
      const cat = document.getElementById('pf_listing_cat')?.value?.trim() || 'meca';
      const price = parseFloat(document.getElementById('pf_listing_price')?.value || '0');
      const unit = document.getElementById('pf_listing_unit')?.value?.trim() || 'unité';
      const desc = document.getElementById('pf_listing_desc')?.value?.trim() || '';

      if (!title) {
        Utils.toast('❌ Titre requis');
        return;
      }

      DB.listings.unshift({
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
        specs: [],
        emoji: '⚙️'
      });

      Utils.toast('✅ Annonce créée (démo)');
      Router.navigate('listings');
    },

    renderPostCapacity() {
      mount('post-capacity', `
        <div class="page-header">
          <div class="page-header-left">
            <h1>Publier une capacité</h1>
            <p>Décris une capacité de production.</p>
          </div>
        </div>

        <div class="card" style="padding:16px">
          ${field('Titre', 'pf_cap_title', 'Ex: Découpe laser tôle acier')}
          ${field('Process', 'pf_cap_process', 'Ex: découpe laser')}
          ${field('Disponibilité', 'pf_cap_avail', 'immediate | two_weeks | one_month')}
          ${textarea('Description', 'pf_cap_desc', 'Matériaux, dimensions, volumes…')}
          ${actions('PostForms.saveCapacity()', 'capacity')}
        </div>
      `);
    },

    saveCapacity() {
      ensureDbArrays();
      const title = document.getElementById('pf_cap_title')?.value?.trim();
      const process = document.getElementById('pf_cap_process')?.value?.trim();
      const availability = document.getElementById('pf_cap_avail')?.value?.trim() || 'immediate';
      const description = document.getElementById('pf_cap_desc')?.value?.trim() || '';

      if (!title || !process) {
        Utils.toast('❌ Titre + process requis');
        return;
      }

      DB.capacities.unshift({
        id: uid(),
        title,
        process,
        availability,
        description,
        supplier: 'Mon atelier',
        location: 'France',
        emoji: '🏭'
      });

      Utils.toast('✅ Capacité publiée (démo)');
      Router.navigate('capacity');
    },

    renderPostNeed() {
      mount('post-need', `
        <div class="page-header">
          <div class="page-header-left">
            <h1>Déposer un besoin</h1>
            <p>Décris un besoin de production pour recevoir des propositions.</p>
          </div>
        </div>

        <div class="card" style="padding:16px">
          ${field('Titre', 'pf_need_title', 'Ex: Série de 200 pièces CNC')}
          ${field('Process', 'pf_need_process', 'Ex: tournage / fraisage')}
          ${field('Urgence', 'pf_need_urg', 'urgent | standard | flexible')}
          ${textarea('Description', 'pf_need_desc', 'Matière, tolérances, délais…')}
          ${actions('PostForms.saveNeed()', 'capacity')}
        </div>
      `);
    },

    saveNeed() {
      ensureDbArrays();
      const title = document.getElementById('pf_need_title')?.value?.trim();
      const process = document.getElementById('pf_need_process')?.value?.trim();
      const urgency = document.getElementById('pf_need_urg')?.value?.trim() || 'standard';
      const description = document.getElementById('pf_need_desc')?.value?.trim() || '';

      if (!title || !process) {
        Utils.toast('❌ Titre + process requis');
        return;
      }

      DB.needs.unshift({
        id: uid(),
        title,
        process,
        urgency,
        description,
        buyer: 'Mon entreprise',
        emoji: '📋'
      });

      Utils.toast('✅ Besoin créé (démo)');
      Router.navigate('capacity');
    },

    renderPostExpert() {
      mount('post-expert', `
        <div class="page-header">
          <div class="page-header-left">
            <h1>Créer / mettre à jour mon profil expert</h1>
            <p>Apparaîtra dans la liste des experts.</p>
          </div>
        </div>

        <div class="card" style="padding:16px">
          ${field('Titre', 'pf_exp_title', 'Ex: Expert industrialisation')}
          ${field('Domaine', 'pf_exp_domain', 'Ex: usinage / qualité / supply')}
          ${num('TJM (€)', 'pf_exp_rate', 'Ex: 900')}
          ${textarea('Bio', 'pf_exp_bio', 'Résumé de l’expérience, certifications…')}
          ${actions('PostForms.saveExpert()', 'expertise')}
        </div>
      `);
    },

    saveExpert() {
      ensureDbArrays();
      const title = document.getElementById('pf_exp_title')?.value?.trim();
      const domain = document.getElementById('pf_exp_domain')?.value?.trim();
      const dailyRate = parseFloat(document.getElementById('pf_exp_rate')?.value || '0');
      const bio = document.getElementById('pf_exp_bio')?.value?.trim() || '';

      if (!title || !domain) {
        Utils.toast('❌ Titre + domaine requis');
        return;
      }

      // Normalisation: ExpertiseView attend name/desc/rate/rateUnit/skills/domains/certif...
      DB.experts.unshift({
        id: uid(),
        emoji: '🔬',
        name: 'Mon atelier',
        title,
        company: 'Mon atelier',
        location: 'France',
        experience: '—',
        rating: 5.0,
        reviews: 0,
        rate: dailyRate || 0,
        rateUnit: 'jour',
        available: true,
        availText: 'Disponible immédiatement',
        certif: [],
        desc: bio || '—',
        skills: [],
        missions: 0,
        domains: [domain],
        reviews_list: [],
      });

      Utils.toast('✅ Profil expert enregistré (démo)');
      Router.navigate('expertise');
    }
  };
})();
