// js/views/capacity.js — Module Capacités de Production

const CapacityView = {
  activeTab: 'capacities',
  filterSector: 'all',
  realtimeRefreshTimer: null,

  async syncRemoteData() {
    if (typeof SupabaseConfig === 'undefined' || !SupabaseConfig.isConfigured() || typeof API === 'undefined') return false;
    const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
    if (!session) return false;

    const results = await Promise.allSettled([
      API.getCapacities(),
      API.getProductionNeeds(),
      API.getCapacityProposals(),
    ]);
    const [capacitiesResult, needsResult, proposalsResult] = results;
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        Utils.log('error', 'capacity.remote_section', {
          section: ['capacities', 'needs', 'proposals'][index],
          message: result.reason?.message || String(result.reason),
        });
      }
    });
    const remoteCapacities = capacitiesResult.status === 'fulfilled' ? capacitiesResult.value : null;
    const remoteNeeds = needsResult.status === 'fulfilled' ? needsResult.value : null;
    const remoteProposals = proposalsResult.status === 'fulfilled' ? proposalsResult.value : null;

    if (remoteCapacities) DB.capacities = remoteCapacities.map(capacity => {
      const specs = capacity.specs && !Array.isArray(capacity.specs) ? capacity.specs : {};
      return {
        ...capacity,
        id: capacity.id,
        title: capacity.title,
        process: capacity.process,
        machine: capacity.machine,
        material: capacity.materials || [],
        materials: capacity.materials || [],
        volume: capacity.monthly_volume || '—',
        monthlyVolume: capacity.monthly_volume || null,
        priceRange: capacity.price_range || 'Sur devis',
        certif: capacity.certification || 'À qualifier',
        description: capacity.description || '',
        desc: capacity.description || '',
        location: specs.location || capacity.supplier?.location || 'France',
        company: capacity.supplier?.company || 'Fournisseur',
        supplier: capacity.supplier?.company || 'Fournisseur',
        qualificationStatus: specs.qualificationStatus || 'à qualifier',
        qualityControls: specs.qualityControls || '',
        availability: {
          immediate: 'high',
          two_weeks: 'medium',
          one_month: 'low',
          unavailable: 'unavailable',
        }[capacity.availability] || 'immediate',
        availabilitySource: capacity.availability_source || 'manual',
        availabilityLastConfirmedAt: capacity.availability_last_confirmed_at || capacity.updated_at,
        availabilityStaleAfterHours: Number(capacity.availability_stale_after_hours) || 24,
        emoji: capacity.emoji || 'CP',
      };
    });

    if (remoteNeeds) DB.productionNeeds = remoteNeeds.map(need => {
      const requirements = need.requirements || {};
      const budget = need.budget_max || need.budget_min || 0;
      return {
        ...need,
        id: need.id,
        title: need.title,
        process: need.process,
        material: need.material || 'À préciser',
        quantity: need.quantity || 'À préciser',
        quantityTotal: requirements.quantityTotal || null,
        lotCount: requirements.lotCount || null,
        lotSize: requirements.lotSize || null,
        tolerance: requirements.tolerance || '',
        firstLotDate: requirements.firstLotDate || '',
        certifications: requirements.certification ? [requirements.certification] : [],
        certificationRequired: requirements.certification || '',
        qualityControl: requirements.qualityControl || '',
        secondaryOperations: requirements.secondaryOperations || [],
        deadline: need.deadline || 'À définir',
        budget: budget ? `${Number(budget).toLocaleString('fr-FR')} €` : 'Sur devis',
        budgetVal: budget,
        desc: need.description || '',
        proposals: need.proposal_count || 0,
        tags: need.tags || [],
        company: need.buyer?.company || 'Acheteur',
        location: need.buyer?.location || 'France',
        emoji: need.emoji || 'BN',
      };
    });
    if (remoteProposals) DB.capacityProposals = remoteProposals.map(proposal => ({
      ...proposal,
      id: proposal.id,
      needId: proposal.need_id,
      capacityId: proposal.capacity_id,
      supplierId: proposal.supplier_id,
      status: proposal.status === 'pending' ? 'submitted' : proposal.status,
      amount: proposal.price_cents ? proposal.price_cents / 100 : null,
      priceCents: proposal.price_cents || null,
      leadTime: proposal.lead_time || '',
      message: proposal.message || '',
      ...(proposal.details || {}),
      needTitle: proposal.need?.title || '',
      capacityTitle: proposal.capacity?.title || '',
    }));
    return results.some(result => result.status === 'fulfilled');
  },

  async render(params = {}) {
    DemoStore.initialize();
    try {
      await this.syncRemoteData();
    } catch (error) {
      Utils.log('error', 'capacity.load', { message: error?.message || String(error) });
      Utils.toast('Données locales utilisées : synchronisation Supabase indisponible.', 'error');
    }
    this.subscribeToRealtime();
    const v = document.getElementById('view-capacity');
    const consultations = DemoStore.consultations();
    const openProposals = (DB.capacityProposals || []).filter(proposal => proposal.status === 'submitted').length;
    const needsToProcess = DB.productionNeeds.filter(need => !(DB.capacityProposals || []).some(p => String(p.needId) === String(need.id) && ['submitted', 'accepted'].includes(p.status))).length;
    const engagedNeeds = DB.productionNeeds.filter(need => need.status === 'awarded' || (DB.capacityProposals || []).some(p => String(p.needId) === String(need.id) && p.status === 'accepted')).length;
    const activeCapacities = DB.capacities.filter(capacity => capacity.availability !== 'unavailable').length;
    v.innerHTML = `
      <div class="inner">
        <!-- HERO -->
        <div class="capacity-hero">
          <div>
            <h2>Capacités de <span>Production</span></h2>
            <p>Connectez vos besoins de production aux capacités disponibles des sous-traitants industriels français. Matching intelligent par procédé, matière et disponibilité.</p>
            <div class="capacity-hero-actions">
              <button class="btn btn-teal" data-capacity-action="tab:capacities">Voir les capacités</button>
              <button class="btn btn-ghost" data-capacity-action="tab:needs">Besoins en cours</button>
              <button class="btn btn-ghost" data-capacity-action="tab:consultations">Centre de suivi <span class="badge badge-gray">${consultations.length}</span></button>
              <button class="btn btn-primary" data-route="post-capacity">+ Publier ma capacité</button>
            </div>
          </div>
          <div class="capacity-kpis">
            <div class="capacity-kpi capacity-kpi-teal">
              <div class="capacity-kpi-value" id="capacity-active-count">${activeCapacities}</div>
              <div class="label-mono capacity-kpi-label">Capacités planifiables</div>
            </div>
            <div class="capacity-kpi capacity-kpi-orange">
              <div class="capacity-kpi-value">${openProposals}</div>
              <div class="label-mono capacity-kpi-label">Propositions à traiter</div>
            </div>
          </div>
        </div>

        <!-- FILTER BAR -->
        <div class="market-bar">
          <div class="search-wrap">
            <span class="search-icon">⌕</span>
            <input type="text" id="cap-search" data-capacity-search placeholder="Procédé, matière, machine, localisation…">
          </div>
          <div class="capacity-filter-chips" id="cap-chips">
            <div class="chip teal active" data-capacity-action="sector:all">Tous secteurs</div>
            <div class="chip teal" data-capacity-action="sector:Mécanique">Mécanique</div>
            <div class="chip teal" data-capacity-action="sector:Chaudronnerie">Chaudronnerie</div>
            <div class="chip teal" data-capacity-action="sector:Plasturgie">Plasturgie</div>
            <div class="chip teal" data-capacity-action="sector:Électrique">Électrique</div>
          </div>
        </div>

        <!-- TABS -->
        <div class="tabs">
          <div class="tab active" id="tab-cap-capacities" data-capacity-action="tab:capacities">
            Capacités disponibles <span class="capacity-tab-count capacity-tab-count-teal" id="capacity-tab-count">${DB.capacities.length}</span>
          </div>
          <div class="tab" id="tab-cap-needs" data-capacity-action="tab:needs">
            À traiter <span class="capacity-tab-count capacity-tab-count-orange">${needsToProcess}</span>
          </div>
          <div class="tab" id="tab-cap-matching" data-capacity-action="tab:matching">
            Matching faisabilité <span class="capacity-tab-count capacity-tab-count-green">${engagedNeeds}</span>
          </div>
          <div class="tab" id="tab-cap-consultations" data-capacity-action="tab:consultations">
            Consultations <span class="capacity-tab-count capacity-tab-count-orange">${consultations.filter(item => ['todo','compare','sent'].includes(item.state)).length}</span>
          </div>
        </div>

        <!-- CONTENT AREA -->
        <div id="cap-content"></div>
        <div class="info-box teal capacity-info">
          <strong>Règle opérationnelle :</strong> une capacité exploitable doit préciser le procédé, les matières, le volume, la disponibilité, les certifications et les critères de contrôle avant d’être proposée sur un besoin.
        </div>
      </div>
    `;
    this.showTab('capacities');
    if (params.detail) this.showDetail(params.detail);
    if (params.need) this.showNeedDetail(params.need);
  },

  subscribeToRealtime() {
    if (
      typeof Realtime === 'undefined'
      || typeof SupabaseConfig === 'undefined'
      || !SupabaseConfig.isConfigured()
      || Realtime.channels.capacityAvailability
    ) return;

    Realtime.subscribeToCapacityAvailability(() => {
      clearTimeout(this.realtimeRefreshTimer);
      this.realtimeRefreshTimer = setTimeout(async () => {
        try {
          await this.syncRemoteData();
          if (!document.getElementById('view-capacity')) return;
          this.applyFilters();
          const activeCount = DB.capacities.filter(capacity => capacity.availability !== 'unavailable').length;
          const activeCountEl = document.getElementById('capacity-active-count');
          const tabCountEl = document.getElementById('capacity-tab-count');
          if (activeCountEl) activeCountEl.textContent = String(activeCount);
          if (tabCountEl) tabCountEl.textContent = String(DB.capacities.length);
        } catch (error) {
          Utils.log('error', 'capacity.realtime_refresh', {
            message: error?.message || String(error),
          });
        }
      }, 250);
    });
  },

  availabilityFreshness(capacity) {
    const confirmedAt = new Date(capacity.availabilityLastConfirmedAt || '').getTime();
    const staleAfter = (capacity.availabilityStaleAfterHours || 24) * 60 * 60 * 1000;
    if (!Number.isFinite(confirmedAt)) {
      return { stale: true, label: 'Jamais confirmée' };
    }
    const age = Math.max(0, Date.now() - confirmedAt);
    const stale = age > staleAfter;
    const hours = Math.floor(age / (60 * 60 * 1000));
    const label = hours < 1 ? 'Confirmée il y a moins d’une heure' : `Confirmée il y a ${hours} h`;
    return { stale, label };
  },

  focusConsultation(id) {
    const cards = [...document.querySelectorAll('#cap-content [data-consultation-id]')];
    const card = cards.find(item => item.dataset.consultationId === String(id));
    if (!card) return;
    cards.forEach(item => item.classList.remove('consultation-card-focused'));
    card.classList.add('consultation-card-focused');
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  },

  showTab(tab) {
    this.activeTab = tab;
    ['capacities','needs','matching','consultations'].forEach(t => {
      const el = document.getElementById(`tab-cap-${t}`);
      if (el) el.classList.toggle('active', t === tab);
    });
    this.applyFilters();
  },

  setSector(sector, el) {
    this.filterSector = sector;
    document.querySelectorAll('#cap-chips .chip').forEach(c => c.classList.remove('active'));
    el.classList.add('active');
    this.applyFilters();
  },

  applyFilters() {
    const q = (document.getElementById('cap-search')?.value || '').toLowerCase();
    const tab = this.activeTab;

    if (tab === 'capacities') {
      let data = DB.capacities;
      if (this.filterSector !== 'all') data = data.filter(c => (c.sector || '') === this.filterSector);
      if (q) data = data.filter(c => {
        const title = (c.title || '').toLowerCase();
        const company = (c.company || c.supplier || '').toLowerCase();
        const machine = (c.machine || c.process || '').toLowerCase();
        const location = (c.location || '').toLowerCase();
        const material = Array.isArray(c.material) ? c.material : [];
        return (
          title.includes(q) ||
          company.includes(q) ||
          machine.includes(q) ||
          location.includes(q) ||
          material.some(m => (m || '').toLowerCase().includes(q))
        );
      });
      this.renderCapacities(data);
    } else if (tab === 'needs') {
      let data = DB.productionNeeds;
      if (q) data = data.filter(n =>
        (n.title || '').toLowerCase().includes(q) ||
        (n.process || '').toLowerCase().includes(q) ||
        (n.material || '').toLowerCase().includes(q) ||
        (n.company || '').toLowerCase().includes(q)
      );
      this.renderNeeds(data);
    } else if (tab === 'matching') {
      this.renderMatching();
    } else {
      this.renderConsultations();
    }
  },

  renderConsultations() {
    const el = document.getElementById('cap-content');
    const role = App.state.role;
    const groups = ['supplier', 'expert'].includes(role)
      ? [['todo', 'À traiter'], ['sent', 'Propositions envoyées'], ['retained', 'Retenues'], ['execution', 'Production / exécution'], ['closed', 'Clôturées']]
      : [['published', 'Publiées'], ['compare', 'Réponses à comparer'], ['selected', 'Retenues / à formaliser'], ['execution', 'Engagées'], ['closed', 'Clôturées']];
    const consultations = DemoStore.consultations(role);
    const card = item => `
      <article class="consultation-card" data-consultation-id="${Utils.safeAttr(item.id)}">
        <div class="consultation-card-head">
          <div><span class="label-mono">${Utils.safeText(item.reference)}</span><h3>${Utils.safeText(item.title)}</h3></div>
          <span class="badge ${item.state === 'closed' ? 'badge-gray' : item.state === 'compare' || item.state === 'todo' ? 'badge-orange' : 'badge-teal'}">${Utils.safeText(item.stateLabel)}</span>
        </div>
        <div class="consultation-meta"><span>${Utils.safeText(item.typeLabel)}</span><span>Échéance : ${Utils.safeText(item.deadline)}</span><span>SLA : ${Utils.safeText(item.sla)}</span><span>${item.responses} réponse${item.responses > 1 ? 's' : ''}</span><span class="badge badge-gray">${Utils.safeText(item.pilotState || 'à qualifier')}</span></div>
        <div class="consultation-next"><strong>Prochaine action</strong><span>${Utils.safeText(item.nextAction)}</span></div>
        <div class="consultation-foot"><span class="badge badge-gray">${Utils.safeText(item.qualification)}</span><div><button class="btn btn-ghost btn-sm" data-capacity-action="messages">Messages</button><button class="btn btn-primary btn-sm" data-capacity-action="open-consultation:${Utils.safeAttr(item.id)}">Ouvrir le suivi</button></div></div>
      </article>`;
    el.innerHTML = `<div class="consultation-intro"><div><h3>Centre de suivi des consultations</h3><p>Un même espace pour les consultations de production et leurs prochaines actions.</p></div><span class="badge badge-teal">${consultations.length} dossier${consultations.length > 1 ? 's' : ''}</span></div>
      ${groups.map(([state, label]) => {
        const items = consultations.filter(item => item.state === state);
        return items.length ? `<section class="consultation-group"><div class="section-divider">${label} <span class="badge badge-gray">${items.length}</span></div><div class="consultation-list">${items.map(card).join('')}</div></section>` : '';
      }).join('') || '<div class="empty-state"><h3>Aucune consultation à afficher</h3><p>Les nouvelles consultations apparaîtront ici avec leur dossier métier.</p></div>'}`;
  },

  renderCapacities(data) {
    const el = document.getElementById('cap-content');
    if (!data.length) {
      el.innerHTML = `<div class="empty-state"><h3>Aucune capacité trouvée</h3><p>Modifiez vos critères ou publiez votre propre capacité</p><button class="btn btn-teal" data-route="post-capacity">+ Publier une capacité</button></div>`;
      return;
    }
    el.innerHTML = `<div class="grid-2">${data.map(c => {
      const company = c.company || c.supplier || 'Mon atelier';
      const emoji   = c.emoji || 'CP';
      const certif  = c.certif || '—';
      const location = c.location || 'France';
      const machineLabel = String(c.machine || c.process || '—').split(' ').slice(0,3).join(' ');
      const dims = c.dims || '—';
      const volume = c.volume || '—';
      const material = Array.isArray(c.material) ? c.material : [];
      const desc = String(c.desc || c.description || '').trim();
      const descPreview = desc ? `${desc.substring(0,100)}…` : '—';
      const priceRange = c.priceRange || 'Sur devis';

      return `
      <div class="capacity-card" data-capacity-action="detail:${c.id}">
        <div class="capacity-card-header">
          <div class="avatar avatar-md">${emoji}</div>
          <div class="capacity-card-main">
            <div class="capacity-card-title">${c.title || 'Capacité'}</div>
            <div class="capacity-card-company">${company} · ${location}</div>
          </div>
          <span class="badge badge-teal">${certif}</span>
        </div>
        <div class="capacity-card-body">
          <div class="capacity-spec-row">
            <span class="capacity-spec">${machineLabel}</span>
            <span class="capacity-spec">${dims}</span>
            <span class="capacity-spec">${volume}</span>
          </div>
          <div class="capacity-materials">
            ${material.map(m => `<span class="chip capacity-material-chip">${m}</span>`).join('')}
          </div>
          <div class="capacity-meta">
          <span>Volume : ${Utils.safeText(volume)}</span>
          <span>·</span>
          <span>Certif. : ${Utils.safeText(certif)}</span>
          </div>
          <div class="capacity-qualifications">
            ${Utils.qualificationBadges(c).slice(0, 3).map(b => `<span class="badge badge-teal">${Utils.safeText(b)}</span>`).join('')}
          </div>
          <div class="capacity-description">${descPreview}</div>
        </div>
        <div class="capacity-card-footer">
          ${Utils.availBadge(c.availability)}
          <div class="capacity-price-action">
            <span class="capacity-price">${priceRange}</span>
            <button class="btn btn-teal btn-sm" data-capacity-action="detail:${c.id}">Détail →</button>
          </div>
        </div>
      </div>
    `;
    }).join('')}</div>`;
  },

  renderNeeds(data) {
    const el = document.getElementById('cap-content');
    if (!data.length) {
      el.innerHTML = `<div class="empty-state"><h3>Aucun besoin ouvert</h3><p>Publiez votre besoin de production pour recevoir des propositions</p><button class="btn btn-primary" data-route="post-need">+ Publier un besoin</button></div>`;
      return;
    }
    const groups = [
      { key: 'todo', label: 'À traiter', items: data.filter(n => !(DB.capacityProposals || []).some(p => String(p.needId) === String(n.id) && ['submitted', 'accepted'].includes(p.status))) },
      { key: 'waiting', label: 'En attente de décision', items: data.filter(n => (DB.capacityProposals || []).some(p => String(p.needId) === String(n.id) && p.status === 'submitted')) },
      { key: 'engaged', label: 'Retenues / engagées', items: data.filter(n => n.status === 'awarded' || (DB.capacityProposals || []).some(p => String(p.needId) === String(n.id) && p.status === 'accepted')) },
    ];
    const cards = items => items.map(n => `
        <div class="need-card" data-capacity-action="need:${Utils.safeAttr(n.id)}">
          <div class="need-card-header">
            <div><div class="need-card-title">${n.emoji} ${n.title}</div><div class="need-card-company">${n.company} · ${n.location}</div></div>
            ${Utils.urgencyBadge(n.urgency)}
          </div>
          <div class="need-card-desc">${Utils.safeText(String(n.desc || '').substring(0,110))}…</div>
          <div class="need-tags">${n.tags.map(t => `<span class="badge badge-gray">${t}</span>`).join('')}</div>
          <div class="need-card-footer"><div><div class="need-deadline">Échéance : ${n.deadline}</div><div class="need-process">Procédé : ${n.process}</div></div>
          <div class="need-summary"><div class="need-budget">${n.budget}</div><div class="need-proposals">${n.proposals || 0} proposition${n.proposals > 1 ? 's' : ''}</div></div></div>
        </div>`).join('');
    el.innerHTML = `
      <div class="needs-publish">
        <button class="btn btn-primary btn-sm" data-route="post-need">+ Publier mon besoin</button>
      </div>
      ${groups.filter(group => group.items.length).map(group => `<div class="needs-group"><div class="section-divider">${group.label} <span class="badge badge-gray">${group.items.length}</span></div><div class="grid-2">${cards(group.items)}</div></div>`).join('')}`;
  },

  renderMatching() {
    const el = document.getElementById('cap-content');
    const matches = [];
    DB.productionNeeds.forEach(need => {
      DB.capacities.forEach(cap => {
        matches.push({ need, cap, result: DemoStore.feasibility(need, cap) });
      });
    });
    matches.sort((a,b) => b.result.score - a.result.score);

    if (!matches.length) {
      el.innerHTML = `<div class="empty-state"><h3>Aucun matching pour l'instant</h3><p>Ajoutez des besoins et des capacités pour activer le matching automatique</p></div>`;
      return;
    }

    el.innerHTML = `
      <div class="info-box teal matching-info">
        <strong>Contrôle de faisabilité déterministe</strong> — chaque critère bloquant est vérifié : procédé, matière, tolérance, certification, date de démarrage et volume.
      </div>
      <div class="matching-list">
        ${matches.slice(0,8).map(m => `
          <div class="card feasibility-card">
            <div>
              <div class="label-mono feasibility-heading">BESOIN</div>
              <div class="feasibility-title">${m.need.emoji} ${m.need.title}</div>
              <div class="feasibility-party">${m.need.company} · ${m.need.location}</div>
              <div class="feasibility-status">${Utils.urgencyBadge(m.need.urgency)}</div>
            </div>
            <div>
              <div class="label-mono feasibility-heading">CAPACITÉ</div>
              <div class="feasibility-title">${m.cap.emoji} ${m.cap.title}</div>
              <div class="feasibility-party">${m.cap.company} · ${m.cap.location}</div>
              <div class="feasibility-status">${Utils.availBadge(m.cap.availability)}</div>
            </div>
            <div class="feasibility-result">
              <div class="match-score vertical ${m.result.status === 'non compatible' ? 'feasibility-fail' : ''}">
                <div class="score-val">${m.result.score}%</div><div class="score-lbl">${Utils.safeText(m.result.status)}</div>
              </div>
              <div class="feasibility-criteria">${m.result.criteria.map(c => `<span class="badge ${c.ok ? 'badge-green' : 'badge-red'}">${c.ok ? '✓' : '×'} ${Utils.safeText(c.label)}</span>`).join('')}</div>
              <div class="feasibility-reasons">${m.result.reasons.length ? m.result.reasons.map(reason => `<div>• ${Utils.safeText(reason)}</div>`).join('') : 'Tous les critères bloquants sont validés.'}</div>
              <div class="feasibility-action">${Utils.safeText(m.result.nextAction)}</div>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  },

  showDetail(id) {
    const cap = DB.capacities.find(c => String(c.id) === String(id));
    if (!cap) return;
    if (String(Router.currentParams?.detail || '') !== String(id)) {
      Router.syncLocation('capacity', { detail: id });
    }
    const specs = Array.isArray(cap.specs) ? cap.specs : [];
    const slots = Array.isArray(cap.slots) ? cap.slots : [];
    const materials = Array.isArray(cap.material) ? cap.material : [];
    const company = cap.company || cap.supplier || 'Mon atelier';
    const freshness = this.availabilityFreshness(cap);
    const v = document.getElementById('view-capacity-detail');
    v.innerHTML = `
      <div class="inner">
        <div class="back-btn" data-route="capacity">← Retour aux capacités</div>
        <div class="capacity-detail-layout">
          <div>
            <div class="capacity-detail-header">
              <div class="avatar avatar-lg">${cap.emoji}</div>
              <div>
                <div class="label-mono capacity-detail-context">${Utils.safeText(cap.sector || 'Production')} · ${Utils.safeText(cap.location || 'France')}</div>
                <h1 class="capacity-detail-title">${Utils.safeText(cap.title)}</h1>
                <div class="capacity-detail-company">${Utils.safeText(company)}</div>
              </div>
            </div>
            <div class="capacity-specs-grid">
              ${specs.length ? specs.map(s => `<div class="spec-box"><div class="spec-box-label">${Utils.safeText(s[0])}</div><div class="spec-box-val">${Utils.safeText(s[1])}</div></div>`).join('') : '<div class="spec-box"><div class="spec-box-label">Spécifications</div><div class="spec-box-val">À qualifier</div></div>'}
            </div>
            <div class="section-divider">Description</div>
            <p class="capacity-detail-description">${Utils.safeText(cap.desc || cap.description || 'Description à compléter.')}</p>
            <div class="section-divider">Matières acceptées</div>
            <div class="capacity-material-list">
              ${materials.map(m => `<span class="skill-pill primary">${Utils.safeText(m)}</span>`).join('') || '<span class="badge badge-gray">À qualifier</span>'}
            </div>
            <div class="section-divider">Créneaux disponibles (${new Date().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })})</div>
            <div class="avail-calendar">
              ${['L','M','M','J','V','S','D'].map(d=>`<div class="avail-day header">${d}</div>`).join('')}
              ${Array.from({length:new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate()},(_,i)=>{
                const d = i+1;
                const slot = slots.includes(`${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2,'0')}-${String(d).padStart(2,'0')}`);
                const cls = slot ? 'free' : (d % 7 === 0 || d % 7 === 6 ? 'busy' : (d % 3 === 0 ? 'partial' : 'busy'));
                return `<div class="avail-day ${cls}" title="${d} mars">${d}</div>`;
              }).join('')}
            </div>
            <div class="capacity-availability-legend">
              <span><span class="free">■</span> Disponible</span>
              <span><span class="partial">■</span> Partiel</span>
              <span><span class="busy">■</span> Occupé</span>
            </div>
          </div>
          <div>
            <div class="buy-panel">
              <div class="label-mono capacity-rate-label">TARIF HORAIRE</div>
              <div class="buy-price">${cap.priceRange}</div>
              <div class="capacity-rate-note">Hors transport & outillage</div>
              ${Utils.availBadge(cap.availability)}
              <div class="capacity-availability-freshness ${freshness.stale ? 'is-stale' : ''}">
                <strong>${freshness.stale ? 'Disponibilité à reconfirmer' : 'Disponibilité vérifiée'}</strong>
                <span>${Utils.safeText(freshness.label)} · source ${Utils.safeText(cap.availabilitySource || 'manual')}</span>
              </div>
              ${App.isProviderRole() ? `
                <label class="form-row capacity-availability-form">
                  <div class="form-label">Mettre à jour la disponibilité</div>
                  <select class="input" data-capacity-availability="${Utils.safeAttr(cap.id)}">
                    <option value="high" ${cap.availability === 'high' ? 'selected' : ''}>Immédiate</option>
                    <option value="medium" ${cap.availability === 'medium' ? 'selected' : ''}>Sous 2 semaines</option>
                    <option value="low" ${cap.availability === 'low' ? 'selected' : ''}>Sous 3 semaines</option>
                    <option value="unavailable" ${cap.availability === 'unavailable' ? 'selected' : ''}>Indisponible</option>
                  </select>
                </label>
              ` : ''}
              <div class="capacity-commission">
                <div class="info-box orange">
                  <strong>Commission Fabric'alliance</strong><br>
                  17% sur la valeur de la prestation, prélevés à la validation de livraison.
                </div>
              </div>
              <button class="btn btn-teal btn-full btn-lg" data-capacity-action="contact:${Utils.safeAttr(company)}" data-capacity-id="${Utils.safeAttr(cap.id)}" data-need="votre besoin">
                Contacter ${Utils.safeText(company)}
              </button>
              <button class="btn btn-primary btn-full capacity-detail-action" data-route="post-need">
                + Publier un besoin correspondant
              </button>
              <div class="trust-badges capacity-trust">
                <div class="trust-item">${Utils.safeText(cap.certif || 'Certification à vérifier')}</div>
                <div class="trust-item">Paiement sécurisé Stripe</div>
                <div class="trust-item">Garantie litiges 30 jours</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    Router.showView('capacity-detail');
  },

  showNeedDetail(id) {
    const need = DB.productionNeeds.find(n => String(n.id) === String(id));
    if (!need) return;
    const proposals = (DB.capacityProposals || []).filter(proposal => String(proposal.needId) === String(need.id));
    Utils.openModal('modal-contact', `
      <div class="modal">
        <h3>${need.emoji} ${need.title}</h3>
        <p>${need.desc}</p>
        <div class="need-specs-grid">
          <div class="spec-box"><div class="spec-box-label">Procédé</div><div class="need-spec-value">${need.process}</div></div>
          <div class="spec-box"><div class="spec-box-label">Matière</div><div class="need-spec-value">${Utils.safeText(need.material)}</div></div>
          <div class="spec-box"><div class="spec-box-label">Quantité</div><div class="need-spec-value">${need.quantity}</div></div>
          <div class="spec-box"><div class="spec-box-label">Budget</div><div class="need-spec-value budget">${need.budget}</div></div>
        </div>
        <div class="prequalification-box">
          <div class="section-divider">Préqualification</div>
          <div class="prequalification-grid">${DB.capacities.map(cap => {
            const result = DemoStore.feasibility(need, cap);
            return `<div class="prequalification-item"><div><strong>${Utils.safeText(cap.company || cap.supplier || cap.title)}</strong><span>${Utils.safeText(result.status)} · ${result.score}%</span></div><div class="feasibility-criteria">${result.criteria.map(c => `<span class="badge ${c.ok ? 'badge-green' : 'badge-red'}">${c.ok ? '✓' : '×'} ${Utils.safeText(c.label)}</span>`).join('')}</div></div>`;
          }).join('')}</div>
        </div>
        ${proposals.length ? `
          <div class="section-divider">Propositions reçues</div>
          ${proposals.map(proposal => `
            <div class="card capacity-proposal-card">
              <div class="capacity-proposal-head">
                <strong>${Number(proposal.amount || 0).toLocaleString('fr-FR')} € HT</strong>
                <span class="badge ${proposal.status === 'accepted' ? 'badge-green' : 'badge-gray'}">${proposal.status === 'accepted' ? 'Acceptée' : 'À comparer'}</span>
              </div>
              <div class="capacity-proposal-meta">${Utils.safeText(proposal.leadTime || 'Délai à confirmer')}</div>
              <div class="capacity-proposal-meta">${Utils.safeText(proposal.qualityCommitment || '')}</div>
              ${proposal.technicalReservations ? `<div class="capacity-proposal-meta capacity-proposal-reservations">Réserves : ${Utils.safeText(proposal.technicalReservations)}</div>` : ''}
              ${proposal.qualificationDocuments?.length ? `<div class="capacity-proposal-documents">Pièces : ${Utils.safeText(proposal.qualificationDocuments.join(', '))}</div>` : ''}
              ${!App.isProviderRole() && proposal.status === 'submitted' ? `<button class="btn btn-primary btn-sm capacity-proposal-action" data-capacity-action="accept:${Utils.safeAttr(proposal.id)}" data-need="${Utils.safeAttr(need.id)}">Accepter cette proposition</button>` : ''}
            </div>
          `).join('')}
        ` : ''}
        <div class="modal-actions">
          <button class="btn btn-ghost" data-capacity-action="close">Fermer</button>
          <button type="button" class="btn btn-primary" data-route="workflow" data-case-id="${Utils.safeAttr(need.id)}">Accéder au dossier</button>
          ${App.isProviderRole() ? `<button class="btn btn-teal" data-capacity-action="proposal-modal:${Utils.safeAttr(need.id)}">Envoyer une proposition</button>` : '<span class="badge badge-gray">Seul un fournisseur peut proposer</span>'}
        </div>
      </div>
    `);
  },

  async acceptProposal(proposalId, needId) {
    try {
      const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
      if (session && typeof SupabaseConfig !== 'undefined' && SupabaseConfig.isConfigured() && typeof API !== 'undefined') {
        await API.decideCapacityProposal(proposalId, { status: 'accepted' });
        const proposal = DB.capacityProposals.find(item => String(item.id) === String(proposalId));
        if (proposal) proposal.status = 'accepted';
        const need = DB.productionNeeds.find(item => String(item.id) === String(needId));
        if (need) need.status = 'awarded';
        Utils.toast('Proposition acceptée et synchronisée.');
      } else {
        DemoStore.acceptCapacityProposal(proposalId);
      }
      this.showNeedDetail(needId);
    } catch (error) {
      Utils.log('error', 'capacity.decide_proposal', { message: error?.message || String(error), proposalId });
      Utils.toast('La décision n’a pas pu être enregistrée.', 'error');
    }
  },

  async updateAvailability(capacityId, availability) {
    const capacity = DB.capacities.find(item => String(item.id) === String(capacityId));
    if (!capacity) return;
    try {
      const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
      let updated = null;
      if (session && typeof SupabaseConfig !== 'undefined' && SupabaseConfig.isConfigured() && typeof API !== 'undefined') {
        updated = await API.updateCapacityAvailability(capacityId, availability);
      } else {
        DemoStore.updateCapacityAvailability(capacityId, availability);
        return;
      }
      const serverAvailability = updated?.availability;
      capacity.availability = {
        immediate: 'high',
        two_weeks: 'medium',
        one_month: 'low',
        unavailable: 'unavailable',
      }[serverAvailability] || availability;
      capacity.availabilitySource = updated?.availability_source || 'manual';
      capacity.availabilityLastConfirmedAt = updated?.availability_last_confirmed_at || new Date().toISOString();
      Utils.toast('Disponibilité mise à jour et synchronisée.');
    } catch (error) {
      Utils.log('error', 'capacity.update_availability', { message: error?.message || String(error), capacityId });
      Utils.toast('La disponibilité n’a pas pu être mise à jour.', 'error');
    }
  },

  openContactModal(company, need, capacityId) {
    if (App.isProviderRole()) {
      Utils.toast('Un fournisseur ne peut pas déposer une demande acheteur', 'error');
      return;
    }
    Utils.openModal('modal-contact', `
      <div class="modal">
        <h3>Contacter ${company}</h3>
        <p>Envoyez votre demande de devis pour <strong>${need}</strong>. L'équipe vous répondra sous 24h.</p>
        <div class="form-group"><label>Votre besoin détaillé</label><textarea class="form-control textarea" id="capacity-request-message" placeholder="Décrivez votre besoin, quantités, délais souhaités, tolérances…"></textarea></div>
        <div class="form-group"><label>Fichiers joints (plan, DXF…)</label><input class="form-control" type="text" placeholder="Déposez vos fichiers ici ou collez un lien"></div>
        <div class="modal-actions">
          <button class="btn btn-ghost" data-capacity-action="close">Annuler</button>
          <button class="btn btn-teal" data-capacity-action="send-request" data-company="${Utils.safeAttr(company)}" data-capacity-id="${Utils.safeAttr(capacityId || '')}" data-need="${Utils.safeAttr(need)}">Envoyer la demande</button>
        </div>
      </div>
    `);
  },

  openProposalModal(needId) {
    if (!App.isProviderRole()) {
      Utils.toast('Action réservée au fournisseur', 'error');
      return;
    }
    const need = DB.productionNeeds.find(item => String(item.id) === String(needId));
    if (!need) return;
    Utils.openModal('modal-contact', `
      <div class="modal">
        <h3>Répondre au besoin</h3>
        <p>Formalisez une proposition exploitable par l’acheteur : prix, délai et engagement qualité.</p>
        <div class="form-group"><label>Prix proposé (€ HT)</label><input class="form-control" id="capacity-proposal-amount" type="number" value="${need.budgetVal || ''}" min="0"></div>
        <div class="form-group"><label>Délai ferme</label><input class="form-control" id="capacity-proposal-lead-time" placeholder="Ex. 6 semaines, livraison en 3 lots"></div>
        <div class="form-group"><label>Prix par lot (€ HT)</label><input class="form-control" id="capacity-proposal-lot-price" type="number" placeholder="Ex. 7200"></div>
        <div class="form-group"><label>Délai du premier lot</label><input class="form-control" id="capacity-proposal-first-lot" placeholder="Ex. 4 semaines"></div>
        <div class="form-group"><label>Engagement qualité</label><textarea class="form-control textarea" id="capacity-proposal-quality" placeholder="Contrôles, certificat matière, rapport dimensionnel…"></textarea></div>
        <div class="form-group"><label>Réserves techniques</label><textarea class="form-control textarea" id="capacity-proposal-reservations" placeholder="Aucune réserve ou préciser les hypothèses"></textarea></div>
        <div class="form-group"><label>Pièces de qualification</label><input class="form-control" id="capacity-proposal-documents" placeholder="Ex. ISO 9001.pdf, PV dimensionnel.pdf"></div>
        <div class="modal-actions">
          <button class="btn btn-ghost" data-capacity-action="close">Annuler</button>
          <button class="btn btn-teal" data-capacity-action="submit:${need.id}">Envoyer la proposition</button>
        </div>
      </div>
    `);
  },

  async submitProposal(needId) {
    const need = DB.productionNeeds.find(item => String(item.id) === String(needId));
    if (!need) return;
    const amount = parseFloat(document.getElementById('capacity-proposal-amount')?.value || '0');
    const leadTime = document.getElementById('capacity-proposal-lead-time')?.value?.trim();
    const qualityCommitment = document.getElementById('capacity-proposal-quality')?.value?.trim();
    const lotPrice = parseFloat(document.getElementById('capacity-proposal-lot-price')?.value || '0');
    const firstLotLeadTime = document.getElementById('capacity-proposal-first-lot')?.value?.trim();
    const technicalReservations = document.getElementById('capacity-proposal-reservations')?.value?.trim() || '';
    const qualificationDocuments = document.getElementById('capacity-proposal-documents')?.value?.split(',').map(value => value.trim()).filter(Boolean) || [];
    if (!amount || !lotPrice || !leadTime || !firstLotLeadTime || !qualityCommitment) {
      Utils.toast('Prix total, prix par lot, délais et engagement qualité requis', 'error');
      return;
    }
    try {
      const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
      if (session && typeof SupabaseConfig !== 'undefined' && SupabaseConfig.isConfigured() && typeof API !== 'undefined') {
        const capacity = DB.capacities.find(item => item.supplier_id === session.user.id || item.supplierId === session.user.id);
        const proposal = await API.sendCapacityProposal({
          needId,
          capacityId: capacity?.id || null,
          message: qualityCommitment,
          priceCents: Math.round(amount * 100),
          leadTime,
          details: {
            amount,
            lotPrice,
            firstLotLeadTime,
            qualityCommitment,
            technicalReservations,
            qualificationDocuments,
          },
        });
        DB.capacityProposals.unshift({
          ...proposal,
          id: proposal.id,
          needId: proposal.need_id,
          capacityId: proposal.capacity_id,
          status: 'submitted',
          amount,
          leadTime,
          lotPrice,
          firstLotLeadTime,
          qualityCommitment,
          technicalReservations,
          qualificationDocuments,
        });
        need.proposals = (need.proposals || 0) + 1;
        Utils.toast('Proposition envoyée et synchronisée.');
      } else {
        DemoStore.submitCapacityProposal(need, { amount, lotPrice, leadTime, firstLotLeadTime, qualityCommitment, technicalReservations, qualificationDocuments });
      }
      Utils.closeModal('modal-contact');
      this.showTab('needs');
    } catch (error) {
      Utils.log('error', 'capacity.submit_proposal', { message: error?.message || String(error), needId: need.id });
      Utils.toast('La proposition n’a pas pu être envoyée.', 'error');
    }
  },

  async sendCapacityRequest(company, need, capacityId) {
    const message = document.getElementById('capacity-request-message')?.value?.trim();
    if (!message) {
      Utils.toast('Décrivez votre besoin avant d’envoyer la demande.', 'error');
      return;
    }
    try {
      const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
      const capacity = DB.capacities.find(item => String(item.id) === String(capacityId));
      const supplierId = capacity?.supplier_id || capacity?.supplierId;
      if (session && typeof SupabaseConfig !== 'undefined' && SupabaseConfig.isConfigured() && typeof API !== 'undefined') {
        if (!supplierId) throw new Error('Fournisseur distant introuvable pour cette capacité.');
        const conversationId = await API.getOrCreateConversation(supplierId, 'capacity', capacityId);
        const result = await API.sendMessage(conversationId, message);
        if (result?.conversationMetadataUpdated === false) {
          Utils.toast('Demande envoyée, mais le résumé de la conversation n’a pas pu être actualisé.', 'error');
        } else {
          Utils.toast('Demande envoyée au fournisseur.');
        }
        Utils.closeModal('modal-contact');
        if (typeof MessagesView !== 'undefined') MessagesView.selectedId = conversationId;
        Router.navigate('messages');
      } else {
        DemoStore.requestCapacity({ company, title: need }, message);
        Utils.closeModal('modal-contact');
      }
    } catch (error) {
      Utils.log('error', 'capacity.request_supplier', { message: error?.message || String(error), capacityId });
      Utils.toast('La demande n’a pas pu être envoyée.', 'error');
    }
  },
};
