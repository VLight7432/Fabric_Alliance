// js/views/expertise.js — Module Mise en Relation Expertise Technique

const ExpertiseView = {
  activeTab: 'experts',
  filterDomain: 'all',
  remoteUserId: null,

  async syncRemoteData() {
    if (typeof SupabaseConfig === 'undefined' || !SupabaseConfig.isConfigured() || typeof API === 'undefined') return false;
    const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
    this.remoteUserId = session?.user?.id || null;
    if (!session) return false;
    const results = await Promise.allSettled([
      API.getExperts(),
      API.getMissions(),
      API.getMissionProposals(),
    ]);
    const [expertsResult, missionsResult, proposalsResult] = results;
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        Utils.log('error', 'expertise.remote_section', {
          section: ['experts', 'missions', 'proposals'][index],
          message: result.reason?.message || String(result.reason),
        });
      }
    });
    const experts = expertsResult.status === 'fulfilled' ? expertsResult.value : null;
    const missions = missionsResult.status === 'fulfilled' ? missionsResult.value : null;
    const missionProposals = proposalsResult.status === 'fulfilled' ? proposalsResult.value : null;
    if (experts) DB.experts = experts.map(expert => {
      const profile = expert.profile || {};
      const firstName = profile.first_name || '';
      const lastName = profile.last_name || '';
      const availability = expert.availability || 'unavailable';
      return {
        ...expert,
        id: expert.id,
        ownerId: expert.id,
        name: `${firstName} ${lastName}`.trim() || profile.company || 'Expert industriel',
        company: profile.company || 'Indépendant',
        title: expert.title || 'Expert industriel',
        domain: expert.domain || 'Expertise',
        skills: expert.skills || [],
        certif: expert.certifications || [],
        certifications: expert.certifications || [],
        experience: expert.experience_years || 0,
        rate: expert.daily_rate_cents ? expert.daily_rate_cents / 100 : 0,
        rateUnit: 'jour',
        available: availability === 'available',
        availability,
        verified: Boolean(expert.verified),
        bio: expert.bio || '',
        desc: expert.bio || '',
        location: profile.location || 'France',
        rating: profile.rating || 0,
        reviews: profile.review_count || 0,
      };
    });
    if (missions) DB.missions = missions.map(mission => {
      const budget = mission.budget_max || mission.budget_min || 0;
      const details = mission.details || {};
      return {
        ...mission,
        id: mission.id,
        title: mission.title,
        domain: mission.domain,
        desc: mission.description || '',
        description: mission.description || '',
        skills: mission.skills_needed || [],
        company: mission.buyer?.company || 'Acheteur',
        location: details.location || mission.buyer?.location || 'France',
        mode: details.mode || 'hybrid',
        confidentiality: details.confidentiality || 'standard',
        criticality: details.criticality || mission.urgency || 'normal',
        slaHours: details.slaHours || ({ critical: 4, high: 24, normal: 48 }[mission.urgency] || 48),
        successMetrics: details.successMetrics || '',
        paymentMilestones: details.paymentMilestones || 'completion',
        documents: details.documents || [],
        acceptanceCriteria: details.acceptanceCriteria || '',
        deliverables: details.deliverables || '',
        estimatedDays: details.estimatedDays || null,
        budgetVal: budget,
        budget: budget ? `${Number(budget).toLocaleString('fr-FR')} €` : 'Sur devis',
        deadline: mission.deadline || 'À définir',
        proposals: mission.proposal_count || 0,
        emoji: 'MX',
      };
    });
    if (missionProposals) DB.missionRequests = missionProposals.map(proposal => ({
      ...proposal,
      id: proposal.id,
      missionId: proposal.mission_id,
      expertId: proposal.expert_id,
      status: proposal.status === 'pending' ? 'submitted' : proposal.status,
      amount: proposal.rate_cents ? proposal.rate_cents / 100 : 0,
      duration: proposal.duration || '',
      message: proposal.message || '',
      details: proposal.details || {},
      approach: proposal.details?.approach || proposal.message || '',
      milestones: proposal.details?.milestones || '',
    }));
    return results.some(result => result.status === 'fulfilled');
  },

  async render(params = {}) {
    DemoStore.initialize();
    try {
      await this.syncRemoteData();
    } catch (error) {
      Utils.log('error', 'expertise.load', { message: error?.message || String(error) });
      Utils.toast('Données locales utilisées : synchronisation des experts indisponible.', 'error');
    }
    const v = document.getElementById('view-expertise');
    const consultations = DemoStore.consultations();
    const ownProfile = DB.experts.some(expert => expert.ownerId === (this.remoteUserId || DemoStore.account().id));
    const availableExperts = DB.experts.filter(expert => expert.available).length;
    const verifiedExperts = DB.experts.filter(expert => expert.verified || (expert.certif || []).length > 0).length;
    v.innerHTML = `
      <div class="inner">
        <div class="expertise-hero">
          <div>
            <h2>Expertise <span>Technique</span></h2>
            <p>Trouvez des experts industriels qualifiés pour vos projets : analyse de défaillance, certification qualité, automatismes, matériaux, Lean. Mise en relation directe, facturation sécurisée.</p>
            <div class="expertise-hero-actions">
              <button class="btn btn-purple" data-expertise-action="tab:experts">Voir les experts</button>
              <button class="btn btn-ghost" data-expertise-action="tab:missions">Missions ouvertes</button>
              <button class="btn btn-ghost" data-expertise-action="tab:consultations">Centre de suivi <span class="badge badge-gray">${consultations.length}</span></button>
              <button class="btn btn-primary" data-route="${App.isProviderRole() ? 'post-expert' : 'post-mission'}">${App.isProviderRole() ? (ownProfile ? 'Mettre à jour mon profil' : '+ Proposer mon expertise') : '+ Publier une mission'}</button>
            </div>
          </div>
          <div class="expertise-kpis">
            <div class="expertise-kpi expertise-kpi-purple">
              <div class="expertise-kpi-value">${availableExperts}</div>
              <div class="label-mono expertise-kpi-label">Experts disponibles</div>
            </div>
            <div class="expertise-kpi expertise-kpi-orange">
              <div class="expertise-kpi-value">${verifiedExperts}</div>
              <div class="label-mono expertise-kpi-label">Profils qualifiés</div>
            </div>
          </div>
        </div>

        <div class="market-bar">
          <div class="search-wrap">
            <span class="search-icon">⌕</span>
            <input type="text" id="exp-search" data-expertise-search placeholder="Compétence, domaine, nom…">
          </div>
          <div class="expertise-filter-chips" id="exp-chips">
            <div class="chip purple active" data-expertise-action="domain:all">Tous</div>
            <div class="chip purple" data-expertise-action="domain:Mécanique">Mécanique</div>
            <div class="chip purple" data-expertise-action="domain:Qualité">Qualité</div>
            <div class="chip purple" data-expertise-action="domain:Automatismes">Automatismes</div>
            <div class="chip purple" data-expertise-action="domain:Lean">Lean</div>
            <div class="chip purple" data-expertise-action="domain:Achats">Achats</div>
          </div>
        </div>

        <div class="tabs">
          <div class="tab active" id="tab-exp-experts" data-expertise-action="tab:experts">
            Experts <span class="expertise-tab-count expertise-tab-count-purple">${DB.experts.length}</span>
          </div>
          <div class="tab" id="tab-exp-missions" data-expertise-action="tab:missions">
            Missions ouvertes <span class="expertise-tab-count expertise-tab-count-orange">${DB.missions.length}</span>
          </div>
          <div class="tab" id="tab-exp-consultations" data-expertise-action="tab:consultations">
            Consultations <span class="expertise-tab-count expertise-tab-count-purple">${consultations.filter(item => ['todo','compare','sent'].includes(item.state)).length}</span>
          </div>
        </div>

        <div id="exp-content"></div>
        <div class="info-box purple expertise-info">
          <strong>Règle opérationnelle :</strong> une mission doit être cadrée par des livrables, un budget, une échéance et un mode de validation avant l’engagement de l’expert.
        </div>
      </div>
    `;
    this.showTab('experts');
    if (params.detail) this.showDetail(params.detail);
  },

  focusConsultation(id) {
    const cards = [...document.querySelectorAll('#exp-content [data-consultation-id]')];
    const card = cards.find(item => item.dataset.consultationId === String(id));
    if (!card) return;
    cards.forEach(item => item.classList.remove('consultation-card-focused'));
    card.classList.add('consultation-card-focused');
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  },

  showTab(tab) {
    this.activeTab = tab;
    ['experts','missions','consultations'].forEach(t => {
      const el = document.getElementById(`tab-exp-${t}`);
      if (el) el.classList.toggle('active', t === tab);
    });
    this.applyFilters();
  },

  setDomain(domain, el) {
    this.filterDomain = domain;
    document.querySelectorAll('#exp-chips .chip').forEach(c => c.classList.remove('active'));
    el.classList.add('active');
    this.applyFilters();
  },

  applyFilters() {
    const q = (document.getElementById('exp-search')?.value || '').toLowerCase();
    if (this.activeTab === 'experts') {
      let data = DB.experts;
      if (this.filterDomain !== 'all') {
        data = data.filter(e =>
          (e.title || '').toLowerCase().includes(this.filterDomain.toLowerCase()) ||
          (Array.isArray(e.skills)?e.skills:[]).some(s => (s||'').toLowerCase().includes(this.filterDomain.toLowerCase())) ||
          (Array.isArray(e.domains)?e.domains:[]).some(d => (d||'').toLowerCase().includes(this.filterDomain.toLowerCase()))
        );
      }
      if (q) data = data.filter(e =>
        (e.name || '').toLowerCase().includes(q) || (e.title || '').toLowerCase().includes(q) ||
        (Array.isArray(e.skills)?e.skills:[]).some(s => (s||'').toLowerCase().includes(q))
      );
      this.renderExperts(data);
    } else if (this.activeTab === 'missions') {
      let data = DB.missions;
      if (q) data = data.filter(m =>
        m.title.toLowerCase().includes(q) || m.domain.toLowerCase().includes(q) ||
        m.skills.some(s => s.toLowerCase().includes(q))
      );
      this.renderMissions(data);
    } else {
      this.renderConsultations();
    }
  },

  renderConsultations() {
    const el = document.getElementById('exp-content');
    const role = App.state.role;
    const groups = ['supplier', 'expert'].includes(role)
      ? [['todo', 'À traiter'], ['sent', 'Propositions envoyées'], ['retained', 'Retenues'], ['execution', 'Production / exécution'], ['closed', 'Clôturées']]
      : [['published', 'Publiées'], ['compare', 'Réponses à comparer'], ['selected', 'Retenues / à formaliser'], ['execution', 'Engagées'], ['closed', 'Clôturées']];
    const consultations = DemoStore.consultations(role);
    const card = item => `
      <article class="consultation-card" data-consultation-id="${Utils.safeAttr(item.id)}">
        <div class="consultation-card-head">
          <div><span class="label-mono">${Utils.safeText(item.reference)}</span><h3>${Utils.safeText(item.title)}</h3></div>
          <span class="badge ${item.state === 'closed' ? 'badge-gray' : item.state === 'compare' || item.state === 'todo' ? 'badge-orange' : 'badge-purple'}">${Utils.safeText(item.stateLabel)}</span>
        </div>
        <div class="consultation-meta"><span>${Utils.safeText(item.typeLabel)}</span><span>Échéance : ${Utils.safeText(item.deadline)}</span><span>SLA : ${Utils.safeText(item.sla)}</span><span>${item.responses} réponse${item.responses > 1 ? 's' : ''}</span></div>
        <div class="consultation-next"><strong>Prochaine action</strong><span>${Utils.safeText(item.nextAction)}</span></div>
        <div class="consultation-foot"><span class="badge badge-gray">${Utils.safeText(item.qualification)}</span><div><button class="btn btn-ghost btn-sm" data-expertise-action="messages">Messages</button><button class="btn btn-primary btn-sm" data-expertise-action="open-consultation:${Utils.safeAttr(item.id)}">Ouvrir le suivi</button></div></div>
      </article>`;
    el.innerHTML = `<div class="consultation-intro"><div><h3>Centre de suivi des consultations</h3><p>Missions et réponses regroupées par état, avec un accès direct au dossier métier.</p></div><span class="badge badge-purple">${consultations.length} dossier${consultations.length > 1 ? 's' : ''}</span></div>
      ${groups.map(([state, label]) => {
        const items = consultations.filter(item => item.state === state);
        return items.length ? `<section class="consultation-group"><div class="section-divider">${label} <span class="badge badge-gray">${items.length}</span></div><div class="consultation-list">${items.map(card).join('')}</div></section>` : '';
      }).join('') || '<div class="empty-state"><h3>Aucune consultation à afficher</h3><p>Les nouvelles missions apparaîtront ici avec leur dossier métier.</p></div>'}`;
  },

  renderExperts(data) {
    const el = document.getElementById('exp-content');
    if (!data.length) {
      el.innerHTML = `<div class="empty-state"><h3>Aucun expert trouvé</h3><p>Essayez d'autres critères</p></div>`;
      return;
    }
    el.innerHTML = `<div class="grid-3">${data.map(e => `
      <div class="expert-card" data-expertise-action="detail:${Utils.safeAttr(e.id)}">
        <div class="expert-card-top">
          <div class="avatar avatar-md">${Utils.safeText(e.emoji)}</div>
          <div class="expert-card-identity">
            <div class="expert-name">${Utils.safeText(e.name)}</div>
            <div class="expert-title">${Utils.safeText(e.title)}</div>
            <div class="rating-row"><span class="stars">★★★★★</span>${e.rating} <span class="expert-review-count">(${e.reviews} avis)</span></div>
          </div>
        </div>
        <div class="expert-card-body">
          <div class="expert-desc">${Utils.safeText(String(e.desc || e.bio || '').trim() ? String(e.desc || e.bio).substring(0,100) + '…' : '—')}</div>
          <div class="expert-tags">
            ${(Array.isArray(e.skills)?e.skills:[]).slice(0,4).map(s => `<span class="expert-tag">${Utils.safeText(s)}</span>`).join('')}
          </div>
        </div>
        <div class="expert-card-footer">
          <div class="expert-rate">${Number(e.rate||0).toLocaleString('fr')}€ <span>/ ${(e.rateUnit||'jour')}</span></div>
          <div class="expert-avail ${e.available ? '' : 'busy'}">
            <span class="status-dot"></span>
            ${e.availText || (e.available ? 'Disponible' : 'Indisponible')}
          </div>
          ${e.certif?.length ? '<span class="badge badge-teal">Qualifié</span>' : '<span class="badge badge-gray">À qualifier</span>'}
        </div>
        <div class="expert-card-badges">
          ${Utils.qualificationBadges({ certif: e.certif, verified: e.verified }).slice(0, 2).map(b => `<span class="badge badge-teal">${Utils.safeText(b)}</span>`).join('')}
          ${e.cv ? '<span class="badge badge-gray">CV disponible</span>' : ''}
        </div>
      </div>
    `).join('')}</div>`;
  },

  renderMissions(data) {
    const el = document.getElementById('exp-content');
    if (!data.length) {
      el.innerHTML = `<div class="empty-state"><h3>Aucune mission ouverte</h3><p>Publiez votre besoin d'expertise</p><button class="btn btn-purple" data-route="post-mission">+ Publier une mission</button></div>`;
      return;
    }
    const groups = [
      { label: 'À qualifier', items: data.filter(m => !['in_progress', 'completed'].includes(m.status) && !(DB.missionRequests || []).some(p => String(p.missionId) === String(m.id) && p.status === 'submitted')) },
      { label: 'Propositions en attente', items: data.filter(m => (DB.missionRequests || []).some(p => String(p.missionId) === String(m.id) && p.status === 'submitted')) },
      { label: 'Retenues / engagées', items: data.filter(m => m.status === 'in_progress' || (DB.missionRequests || []).some(p => String(p.missionId) === String(m.id) && p.status === 'accepted')) },
      { label: 'Clôturées', items: data.filter(m => m.status === 'completed') },
    ];
    const cards = items => items.map(m => `
        <div class="mission-card" data-expertise-action="mission:${Utils.safeAttr(m.id)}">
          <div class="mission-card-title">${Utils.safeText(m.title)}</div>
          <div class="mission-card-meta">${Utils.safeText(m.company)} · ${Utils.safeText(m.location)} · ${Utils.safeText(m.domain)}</div>
          <div class="mission-skills">${m.skills.map(s=>`<span class="expert-tag">${Utils.safeText(s)}</span>`).join('')}</div>
          <p class="mission-description">${Utils.safeText(m.desc.substring(0,110))}…</p>
          <div class="mission-footer"><div><div class="mission-budget">${Utils.safeText(m.budget)}</div>          <div class="mission-deadline">Échéance : ${Utils.safeText(m.deadline)} · SLA ${Utils.safeText(String(m.slaHours || 48))} h · ${m.estimatedDays ? `${Utils.safeText(m.estimatedDays)} j · ` : ''}${m.proposals} proposition${m.proposals>1?'s':''}</div></div><div class="mission-status">${Utils.urgencyBadge(m.urgency)}<div class="mission-state">${m.status === 'in_progress' ? 'Engagée' : m.status === 'completed' ? 'Clôturée' : 'À traiter'}</div></div></div>
        </div>`).join('');
    el.innerHTML = `
      <div class="mission-actions">
        <button class="btn btn-primary btn-sm" data-route="post-mission">+ Publier une mission</button>
      </div>
      ${groups.filter(group => group.items.length).map(group => `<div class="mission-group"><div class="section-divider">${group.label} <span class="badge badge-gray">${group.items.length}</span></div><div class="grid-2">${cards(group.items)}</div></div>`).join('')}`;
  },

  showDetail(id) {
    const exp = DB.experts.find(e => String(e.id) === String(id));
    if (!exp) return;
    if (String(Router.currentParams?.detail || '') !== String(id)) {
      Router.syncLocation('expertise', { detail: id });
    }
    const v = document.getElementById('view-expert-detail');
    v.innerHTML = `
      <div class="inner">
        <div class="back-btn" data-route="expertise">← Retour aux experts</div>
        <div class="expert-detail-layout">
          <div>
            <div class="expert-profile-header">
              <div class="avatar avatar-lg">${Utils.safeText(exp.emoji)}</div>
              <div class="expert-profile-info">
                <h1>${Utils.safeText(exp.name)}</h1>
                <div class="subtitle">${Utils.safeText(exp.title)} · ${Utils.safeText(exp.company)} · ${Utils.safeText(exp.location)}</div>
                <div class="stat-chips">
                  <div class="stat-chip"><strong>${Utils.safeText(exp.experience)}</strong> d'expérience</div>
                  <div class="stat-chip"><span class="rating-star">★</span> <strong>${exp.rating}</strong> (${exp.reviews} avis)</div>
                  <div class="stat-chip"><strong>${exp.missions}</strong> missions réalisées</div>
                </div>
              </div>
            </div>

            <div class="section-divider">À propos</div>
            <p class="expert-detail-description">${Utils.safeText(exp.desc)}</p>

            <div class="section-divider">Compétences clés</div>
            <div class="skill-list">
              ${(exp.skills||[]).map((s,i) => `<span class="skill-pill ${i<3?'primary':'secondary'}">${Utils.safeText(s)}</span>`).join('')}
            </div>

            <div class="section-divider">Certifications & accréditations</div>
            <div class="expert-certifications">
              ${(exp.certif||[]).map(c => `<span class="badge badge-teal">✓ ${Utils.safeText(c)}</span>`).join('')}
            </div>

            <div class="section-divider">Secteurs d'intervention</div>
            <div class="expert-domains">
              ${(exp.domains||[]).map(d => `<span class="badge badge-gray">${Utils.safeText(d)}</span>`).join('')}
            </div>

            <div class="section-divider">Avis clients (${Number((exp.reviews_list||[]).length)})</div>
            ${(exp.reviews_list||[]).map(r => `
              <div class="review-item">
                <div class="review-header">
                  <div class="review-author">${Utils.safeText(r.author)}</div>
                  <div class="review-rating">
                    <span class="stars review-stars">${'★'.repeat(r.rating)}</span>
                    <span class="review-date">${Utils.safeText(r.date)}</span>
                  </div>
                </div>
                <div class="review-text">${Utils.safeText(r.text)}</div>
              </div>
            `).join('')}
          </div>

          <div>
            <div class="contact-panel">
              <div class="label-mono contact-label">TARIF JOURNALIER</div>
              <div class="contact-price">${exp.rate.toLocaleString('fr')}€ <span>/ ${Utils.safeText(exp.rateUnit)}</span></div>
              <div class="contact-note">HT · Déplacement en sus</div>
              <div class="expert-avail contact-availability ${exp.available?'':'busy'}">
                <span class="status-dot"></span>
                ${Utils.safeText(exp.availText)}
              </div>
              <div class="info-box purple contact-commission">
                <strong>Commission Fabric'alliance</strong><br>
                17% prélevés sur la mission, sécurisant paiement et garantie de résultat.
              </div>
              <button class="btn btn-purple btn-full btn-lg" data-expertise-action="contact:${Utils.safeAttr(exp.id)}">
                Contacter ${Utils.safeText(String(exp.name||'').split(' ')[0] || 'cet expert')}
              </button>
              <button class="btn btn-ghost btn-full contact-discovery" data-expertise-action="contact:${Utils.safeAttr(exp.id)}">
                Demander un appel découverte
              </button>
              <div class="trust-badges contact-trust">
                <div class="trust-item"><span class="trust-icon trust-icon-purple">✓</span>Profil vérifié Fabric'alliance</div>
                <div class="trust-item">Paiement sécurisé à la livraison</div>
                <div class="trust-item">Garantie satisfaction 30 jours</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    Router.showView('expert-detail');
  },

  openContactExpert(id) {
    const exp = DB.experts.find(e => String(e.id) === String(id));
    Utils.openModal('modal-contact', `
      <div class="modal">
        <h3>Contacter ${Utils.safeText(exp.name)}</h3>
        <p>Décrivez votre besoin et ${Utils.safeText(String(exp.name||'').split(' ')[0])} vous répondra sous 24h pour planifier un appel découverte gratuit.</p>
        <div class="form-group"><label>Nature de la mission</label><input class="form-control" placeholder="ex. Analyse de défaillance, Audit qualité…"></div>
        <div class="form-group"><label>Durée estimée</label><input class="form-control" placeholder="ex. 3 jours, 2 semaines…"></div>
        <div class="form-group"><label>Votre message</label><textarea class="form-control textarea" id="expert-request-message" placeholder="Décrivez votre problématique, vos contraintes, vos objectifs…"></textarea></div>
        <div class="modal-actions">
          <button class="btn btn-ghost" data-expertise-action="close">Annuler</button>
          <button class="btn btn-purple" data-expertise-action="send-request:${Utils.safeAttr(exp.id)}">Envoyer →</button>
        </div>
      </div>
    `);
  },

  async sendExpertRequest(id) {
    const expert = DB.experts.find(item => String(item.id) === String(id));
    if (!expert) return;
    const message = document.getElementById('expert-request-message')?.value?.trim();
    if (!message) {
      Utils.toast('Décrivez votre besoin avant d’envoyer la demande.', 'error');
      return;
    }
    try {
      const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
      if (session && typeof SupabaseConfig !== 'undefined' && SupabaseConfig.isConfigured() && typeof API !== 'undefined') {
        const conversationId = await API.getOrCreateConversation(expert.id, 'expertise', expert.id);
        const result = await API.sendMessage(conversationId, message);
        if (result?.conversationMetadataUpdated === false) {
          Utils.toast('Demande envoyée, mais le résumé de la conversation n’a pas pu être actualisé.', 'error');
        } else {
          Utils.toast('Demande envoyée à l’expert.');
        }
        Utils.closeModal('modal-contact');
        if (typeof MessagesView !== 'undefined') MessagesView.selectedId = conversationId;
        Router.navigate('messages');
      } else {
        DemoStore.requestExpert(expert, message);
        Utils.closeModal('modal-contact');
      }
    } catch (error) {
      Utils.log('error', 'expertise.request_expert', { message: error?.message || String(error), expertId: expert.id });
      Utils.toast('La demande n’a pas pu être envoyée.', 'error');
    }
  },

  showMissionModal(id) {
    const m = DB.missions.find(x => String(x.id) === String(id));
    if (!m) return;
    const proposals = (DB.missionRequests || []).filter(proposal => String(proposal.missionId) === String(m.id));
    Utils.openModal('modal-contact', `
      <div class="modal">
        <h3>${Utils.safeText(m.title)}</h3>
        <p>${Utils.safeText(m.desc)}</p>
        <div class="mission-spec-grid">
          <div class="spec-box"><div class="spec-box-label">Budget</div><div class="mission-spec-value mission-budget-value">${Utils.safeText(m.budget)}</div></div>
          <div class="spec-box"><div class="spec-box-label">Deadline</div><div class="mission-spec-value">${Utils.safeText(m.deadline)}</div></div>
          <div class="spec-box"><div class="spec-box-label">Charge estimée</div><div class="mission-spec-value">${m.estimatedDays ? `${Utils.safeText(m.estimatedDays)} jours` : 'À estimer'}</div></div>
          <div class="spec-box"><div class="spec-box-label">Intervention</div><div class="mission-spec-value">${Utils.safeText({ onsite: 'Sur site', remote: 'À distance', hybrid: 'Hybride' }[m.mode] || 'À définir')}</div></div>
          <div class="spec-box"><div class="spec-box-label">SLA de réponse</div><div class="mission-spec-value">${Utils.safeText(String(m.slaHours || 48))} h · ${Utils.safeText({ critical: 'critique', high: 'élevée', normal: 'normale' }[m.criticality] || 'normale')}</div></div>
        </div>
        <div class="spec-box mission-spec-block"><div class="spec-box-label">Livrables attendus</div><div class="mission-spec-value">${Utils.safeText(m.deliverables || 'À cadrer')}</div></div>
        <div class="spec-box mission-spec-block"><div class="spec-box-label">Critères d’acceptation</div><div class="mission-spec-value">${Utils.safeText(m.acceptanceCriteria || 'À cadrer')}</div></div>
        <div class="spec-box mission-spec-block"><div class="spec-box-label">Indicateurs de réussite</div><div class="mission-spec-value">${Utils.safeText(m.successMetrics || 'À cadrer')}</div></div>
        <div class="spec-box mission-spec-block"><div class="spec-box-label">Paiement</div><div class="mission-spec-value">${Utils.safeText({ completion: 'À la livraison', milestones: 'Par jalons', monthly: 'Mensuel' }[m.paymentMilestones] || 'À définir')}</div></div>
        <div class="mission-confidentiality">
          <span class="badge badge-gray">${Utils.safeText({ nda_required: 'NDA requis', confidential: 'Confidentiel', standard: 'Confidentialité standard' }[m.confidentiality] || 'Confidentialité à définir')}</span>
          ${(m.documents || []).map(document => `<span class="badge badge-gray">📎 ${Utils.safeText(document)}</span>`).join('')}
        </div>
        <div class="mission-modal-skills">${(m.skills||[]).map(s=>`<span class="expert-tag">${Utils.safeText(s)}</span>`).join('')}</div>
        ${proposals.length ? `
          <div class="section-divider">Propositions reçues</div>
          ${proposals.map(proposal => `
            <div class="card proposal-card">
              <div class="proposal-header"><strong>${Number(proposal.amount || 0).toLocaleString('fr-FR')} € HT</strong><span class="badge ${proposal.status === 'accepted' ? 'badge-green' : 'badge-gray'}">${proposal.status === 'accepted' ? 'Acceptée' : 'À comparer'}</span></div>
              <div class="proposal-detail">${Utils.safeText(proposal.duration || '')}</div>
              <div class="proposal-detail">${Utils.safeText(proposal.approach || '')}</div>
              <div class="proposal-detail">${Utils.safeText(proposal.milestones || proposal.deliverables || '')}</div>
              ${proposal.contractId ? '<span class="badge badge-purple">Contrat d’expertise actif</span>' : ''}
              ${!App.isProviderRole() && proposal.status === 'submitted' ? `<button class="btn btn-primary btn-sm proposal-action" data-expertise-action="accept:${Utils.safeAttr(proposal.id)}" data-mission="${Utils.safeAttr(m.id)}">Accepter cette proposition</button>` : ''}
            </div>
          `).join('')}
        ` : ''}
        <div class="modal-actions">
          <button class="btn btn-ghost" data-expertise-action="close">Fermer</button>
          <button type="button" class="btn btn-primary" data-route="workflow" data-case-id="${Utils.safeAttr(m.id)}">Accéder au dossier</button>
          ${App.isProviderRole()
            ? `<button class="btn btn-purple" data-expertise-action="proposal-modal:${Utils.safeAttr(m.id)}">Répondre avec une proposition</button>`
            : '<span class="badge badge-gray">Les experts peuvent répondre à cette mission</span>'}
        </div>
      </div>
    `);
  },

  openMissionProposalModal(id) {
    if (!App.isProviderRole()) {
      Utils.toast('Action réservée à un fournisseur / expert', 'error');
      return;
    }
    const mission = DB.missions.find(item => String(item.id) === String(id));
    if (!mission) return;
    const suggestedBudget = mission.budgetVal || String(mission.budget || '')
      .match(/\d[\d\s.]*/g)
      ?.map(value => Number(value.replace(/[^\d]/g, '')))
      .filter(Boolean)[0] || '';
    Utils.closeModal('modal-contact');
    Utils.openModal('modal-contact', `
      <div class="modal">
        <h3>Proposer une réponse</h3>
        <p>Une proposition doit préciser la méthode, les jalons, la charge et les livrables.</p>
        <div class="form-group"><label for="mission-proposal-amount">Budget proposé (€ HT)</label><input class="form-control" id="mission-proposal-amount" type="number" value="${suggestedBudget}" min="0"></div>
        <div class="form-group"><label for="mission-proposal-duration">Durée / planning</label><input class="form-control" id="mission-proposal-duration" placeholder="Ex. 3 jours + restitution sous 10 jours"></div>
        <div class="form-group"><label for="mission-proposal-approach">Méthode proposée</label><textarea class="form-control textarea" id="mission-proposal-approach" placeholder="Diagnostic, méthode, accès nécessaires, points de contrôle…"></textarea></div>
        <div class="form-group"><label for="mission-proposal-milestones">Jalons et livrables</label><textarea class="form-control textarea" id="mission-proposal-milestones" placeholder="Ex. J2 diagnostic · J5 rapport · J6 restitution"></textarea></div>
        <div class="form-group"><label for="mission-proposal-deliverables">Livrables</label><textarea class="form-control textarea" id="mission-proposal-deliverables" placeholder="Rapport, plan d’action, réunion de restitution…">${Utils.safeText(mission.deliverables || '')}</textarea></div>
        <div class="modal-actions">
          <button class="btn btn-ghost" data-expertise-action="close">Annuler</button>
          <button class="btn btn-purple" data-expertise-action="submit:${Utils.safeAttr(mission.id)}">Envoyer la proposition</button>
        </div>
      </div>
    `);
  },

  async submitMissionProposal(id) {
    const mission = DB.missions.find(item => String(item.id) === String(id));
    if (!mission) return;
    const amount = parseFloat(document.getElementById('mission-proposal-amount')?.value || '0');
    const duration = document.getElementById('mission-proposal-duration')?.value?.trim();
    const approach = document.getElementById('mission-proposal-approach')?.value?.trim();
    const milestones = document.getElementById('mission-proposal-milestones')?.value?.trim();
    const deliverables = document.getElementById('mission-proposal-deliverables')?.value?.trim();
    if (!amount) {
      Utils.toast('Le budget proposé est requis.', 'error');
      return;
    }
    if (!duration) {
      Utils.toast('La durée ou le planning est requis.', 'error');
      return;
    }
    if (!approach) {
      Utils.toast('La méthode proposée est requise.', 'error');
      return;
    }
    if (!milestones) {
      Utils.toast('Les jalons et livrables sont requis.', 'error');
      return;
    }
    if (!deliverables) {
      Utils.toast('Les livrables sont requis.', 'error');
      return;
    }
    try {
      const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
      if (session && typeof SupabaseConfig !== 'undefined' && SupabaseConfig.isConfigured() && typeof API !== 'undefined') {
        const proposal = await API.submitMissionProposal({
          missionId: id,
          message: deliverables,
          rateCents: Math.round(amount * 100),
          duration,
          details: { approach, milestones, deliverables },
        });
        DB.missionRequests.unshift({
          ...proposal,
          id: proposal.id,
          missionId: proposal.mission_id,
          expertId: proposal.expert_id,
          status: 'submitted',
          amount,
          duration,
          deliverables,
        });
        mission.proposals = (mission.proposals || 0) + 1;
        Utils.toast('Proposition envoyée et synchronisée.');
      } else {
        DemoStore.submitMissionProposal(mission, { amount, duration, approach, milestones, deliverables });
      }
      Utils.closeModal('modal-contact');
      this.showMissionModal(id);
    } catch (error) {
      Utils.log('error', 'expertise.submit_proposal', { message: error?.message || String(error), missionId: mission.id });
      Utils.toast('La proposition n’a pas pu être envoyée.', 'error');
    }
  },

  async acceptProposal(proposalId, missionId) {
    try {
      const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
      if (session && typeof SupabaseConfig !== 'undefined' && SupabaseConfig.isConfigured() && typeof API !== 'undefined') {
        const contract = await API.acceptExpertProposalAndCreateContract(proposalId);
        const proposal = DB.missionRequests.find(item => String(item.id) === String(proposalId));
        if (proposal) {
          proposal.status = 'accepted';
          proposal.contractId = contract.id;
        }
        const mission = DB.missions.find(item => String(item.id) === String(missionId));
        if (mission) {
          mission.status = 'in_progress';
          mission.contractId = contract.id;
        }
        Utils.toast('Proposition acceptée : contrat d’expertise créé, signatures requises.');
      } else {
        DemoStore.acceptMissionProposal(proposalId);
      }
      this.showMissionModal(missionId);
    } catch (error) {
      Utils.log('error', 'expertise.decide_proposal', { message: error?.message || String(error), proposalId });
      Utils.toast('La décision n’a pas pu être enregistrée.', 'error');
    }
  },
};
