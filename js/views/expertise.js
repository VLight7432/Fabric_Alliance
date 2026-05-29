// js/views/expertise.js — Module Mise en Relation Expertise Technique

const ExpertiseView = {
  activeTab: 'experts',
  filterDomain: 'all',

  render() {
    const v = document.getElementById('view-expertise');
    v.innerHTML = `
      <div class="inner">
        <div class="expertise-hero">
          <div>
            <h2>Expertise <span>Technique</span></h2>
            <p>Trouvez des experts industriels qualifiés pour vos projets : analyse de défaillance, certification qualité, automatismes, matériaux, Lean. Mise en relation directe, facturation sécurisée.</p>
            <div style="display:flex;gap:10px;margin-top:18px;flex-wrap:wrap">
              <button class="btn btn-purple" onclick="ExpertiseView.showTab('experts')">👤 Voir les experts</button>
              <button class="btn btn-ghost" onclick="ExpertiseView.showTab('missions')">📋 Missions ouvertes</button>
              <button class="btn btn-primary" onclick="Router.navigate('post-expert')">+ Proposer mon expertise</button>
            </div>
          </div>
          <div style="display:flex;gap:16px;flex-shrink:0">
            <div style="text-align:center;padding:16px 20px;background:var(--purple-soft);border:1px solid rgba(139,92,246,.25);border-radius:var(--radius)">
              <div style="font-family:var(--font-display);font-size:22px;font-weight:700;color:var(--purple)">${DB.experts.length}</div>
              <div class="label-mono" style="margin-top:4px">Experts actifs</div>
            </div>
            <div style="text-align:center;padding:16px 20px;background:var(--orange-soft);border:1px solid var(--orange-border);border-radius:var(--radius)">
              <div style="font-family:var(--font-display);font-size:22px;font-weight:700;color:var(--orange)">${DB.missions.length}</div>
              <div class="label-mono" style="margin-top:4px">Missions ouvertes</div>
            </div>
          </div>
        </div>

        <div class="market-bar">
          <div class="search-wrap">
            <span class="search-icon">🔍</span>
            <input type="text" id="exp-search" placeholder="Compétence, domaine, nom…" oninput="ExpertiseView.applyFilters()">
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap" id="exp-chips">
            <div class="chip purple active" onclick="ExpertiseView.setDomain('all',this)">Tous</div>
            <div class="chip purple" onclick="ExpertiseView.setDomain('Mécanique',this)">Mécanique</div>
            <div class="chip purple" onclick="ExpertiseView.setDomain('Qualité',this)">Qualité</div>
            <div class="chip purple" onclick="ExpertiseView.setDomain('Automatismes',this)">Automatismes</div>
            <div class="chip purple" onclick="ExpertiseView.setDomain('Lean',this)">Lean</div>
            <div class="chip purple" onclick="ExpertiseView.setDomain('Achats',this)">Achats</div>
          </div>
        </div>

        <div class="tabs">
          <div class="tab active" id="tab-exp-experts" onclick="ExpertiseView.showTab('experts',this)">
            👤 Experts <span style="font-family:var(--font-mono);font-size:10px;margin-left:4px;color:var(--purple)">${DB.experts.length}</span>
          </div>
          <div class="tab" id="tab-exp-missions" onclick="ExpertiseView.showTab('missions',this)">
            📋 Missions ouvertes <span style="font-family:var(--font-mono);font-size:10px;margin-left:4px;color:var(--orange)">${DB.missions.length}</span>
          </div>
        </div>

        <div id="exp-content"></div>
      </div>
    `;
    this.showTab('experts');
  },

  showTab(tab) {
    this.activeTab = tab;
    ['experts','missions'].forEach(t => {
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
    } else {
      let data = DB.missions;
      if (q) data = data.filter(m =>
        m.title.toLowerCase().includes(q) || m.domain.toLowerCase().includes(q) ||
        m.skills.some(s => s.toLowerCase().includes(q))
      );
      this.renderMissions(data);
    }
  },

  renderExperts(data) {
    const el = document.getElementById('exp-content');
    if (!data.length) {
      el.innerHTML = `<div class="empty-state"><div class="empty-icon">👤</div><h3>Aucun expert trouvé</h3><p>Essayez d'autres critères</p></div>`;
      return;
    }
    el.innerHTML = `<div class="grid-3">${data.map(e => `
      <div class="expert-card" onclick="ExpertiseView.showDetail(${e.id})">
        <div class="expert-card-top">
          <div class="avatar avatar-md">${e.emoji}</div>
          <div style="flex:1;min-width:0">
            <div class="expert-name">${e.name}</div>
            <div class="expert-title">${e.title}</div>
            <div class="rating-row"><span class="stars">★★★★★</span>${e.rating} <span style="color:var(--text3)">(${e.reviews} avis)</span></div>
          </div>
        </div>
        <div class="expert-card-body">
          <div class="expert-desc">${String(e.desc || e.bio || '').trim() ? String(e.desc || e.bio).substring(0,100) + '…' : '—'}</div>
          <div class="expert-tags">
            ${(Array.isArray(e.skills)?e.skills:[]).slice(0,4).map(s => `<span class="expert-tag">${s}</span>`).join('')}
          </div>
        </div>
        <div class="expert-card-footer">
          <div class="expert-rate">${Number(e.rate||0).toLocaleString('fr')}€ <span>/ ${(e.rateUnit||'jour')}</span></div>
          <div class="expert-avail ${e.available ? '' : 'busy'}">
            <span style="width:7px;height:7px;border-radius:50%;background:currentColor;display:inline-block"></span>
            ${e.availText || (e.available ? 'Disponible' : 'Indisponible')}
          </div>
        </div>
      </div>
    `).join('')}</div>`;
  },

  renderMissions(data) {
    const el = document.getElementById('exp-content');
    if (!data.length) {
      el.innerHTML = `<div class="empty-state"><div class="empty-icon">📋</div><h3>Aucune mission ouverte</h3><p>Publiez votre besoin d'expertise</p><button class="btn btn-purple" onclick="Router.navigate('post-expert')">+ Publier une mission</button></div>`;
      return;
    }
    el.innerHTML = `
      <div style="display:flex;justify-content:flex-end;margin-bottom:16px">
        <button class="btn btn-primary btn-sm" onclick="Router.navigate('post-expert')">+ Publier une mission</button>
      </div>
      <div class="grid-2">${data.map(m => `
        <div class="mission-card" onclick="ExpertiseView.showMissionModal(${m.id})">
          <div class="mission-card-title">${m.title}</div>
          <div class="mission-card-meta">🏭 ${m.company} · 📍 ${m.location} · 🏷️ ${m.domain}</div>
          <div class="mission-skills">${m.skills.map(s=>`<span class="expert-tag">${s}</span>`).join('')}</div>
          <p style="font-size:12px;color:var(--text2);line-height:1.6;margin-bottom:12px">${m.desc.substring(0,110)}…</p>
          <div class="mission-footer">
            <div>
              <div class="mission-budget">${m.budget}</div>
              <div class="mission-deadline">📅 ${m.deadline} · ${m.proposals} proposition${m.proposals>1?'s':''}</div>
            </div>
            ${Utils.urgencyBadge(m.urgency)}
          </div>
        </div>
      `).join('')}</div>`;
  },

  showDetail(id) {
    const exp = DB.experts.find(e => e.id === id);
    if (!exp) return;
    const v = document.getElementById('view-expert-detail');
    v.innerHTML = `
      <div class="inner">
        <div class="back-btn" onclick="Router.navigate('expertise')">← Retour aux experts</div>
        <div class="expert-detail-layout">
          <div>
            <div class="expert-profile-header">
              <div class="avatar avatar-lg">${exp.emoji}</div>
              <div class="expert-profile-info">
                <h1>${exp.name}</h1>
                <div class="subtitle">${exp.title} · ${exp.company} · 📍 ${exp.location}</div>
                <div class="stat-chips">
                  <div class="stat-chip"><strong>${exp.experience}</strong> d'expérience</div>
                  <div class="stat-chip"><span style="color:var(--orange)">★</span> <strong>${exp.rating}</strong> (${exp.reviews} avis)</div>
                  <div class="stat-chip"><strong>${exp.missions}</strong> missions réalisées</div>
                </div>
              </div>
            </div>

            <div class="section-divider">À propos</div>
            <p style="font-size:13px;color:var(--text2);line-height:1.7;margin-bottom:18px">${exp.desc}</p>

            <div class="section-divider">Compétences clés</div>
            <div class="skill-list">
              ${exp.skills.map((s,i) => `<span class="skill-pill ${i<3?'primary':'secondary'}">${s}</span>`).join('')}
            </div>

            <div class="section-divider">Certifications & accréditations</div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:18px">
              ${exp.certif.map(c => `<span class="badge badge-teal">✓ ${c}</span>`).join('')}
            </div>

            <div class="section-divider">Secteurs d'intervention</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:20px">
              ${exp.domains.map(d => `<span class="badge badge-gray">${d}</span>`).join('')}
            </div>

            <div class="section-divider">Avis clients (${exp.reviews_list.length})</div>
            ${exp.reviews_list.map(r => `
              <div class="review-item">
                <div class="review-header">
                  <div class="review-author">🏭 ${r.author}</div>
                  <div style="display:flex;gap:8px;align-items:center">
                    <span class="stars" style="font-size:11px">${'★'.repeat(r.rating)}</span>
                    <span class="review-date">${r.date}</span>
                  </div>
                </div>
                <div class="review-text">${r.text}</div>
              </div>
            `).join('')}
          </div>

          <div>
            <div class="contact-panel">
              <div class="label-mono" style="margin-bottom:8px">TARIF JOURNALIER</div>
              <div class="contact-price">${exp.rate.toLocaleString('fr')}€ <span>/ ${exp.rateUnit}</span></div>
              <div style="font-size:12px;color:var(--text3);margin-bottom:16px">HT · Déplacement en sus</div>
              <div class="expert-avail ${exp.available?'':'busy'}" style="margin-bottom:16px">
                <span style="width:7px;height:7px;border-radius:50%;background:currentColor;display:inline-block;margin-right:4px"></span>
                ${exp.availText}
              </div>
              <div class="info-box purple" style="margin-bottom:16px">
                <strong>💡 Commission IndustrialFlex</strong><br>
                17% prélevés sur la mission, sécurisant paiement et garantie de résultat.
              </div>
              <button class="btn btn-purple btn-full btn-lg" onclick="ExpertiseView.openContactExpert(${exp.id})">
                📩 Contacter ${exp.name.split(' ')[0]}
              </button>
              <button class="btn btn-ghost btn-full" style="margin-top:10px" onclick="ExpertiseView.openContactExpert(${exp.id})">
                📅 Demander un appel découverte
              </button>
              <div class="trust-badges" style="margin-top:16px">
                <div class="trust-item"><span class="trust-icon" style="color:var(--purple)">✓</span>Profil vérifié IndustrialFlex</div>
                <div class="trust-item"><span class="trust-icon">🔒</span>Paiement sécurisé à la livraison</div>
                <div class="trust-item"><span class="trust-icon">🛡️</span>Garantie satisfaction 30 jours</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    Router.showView('expert-detail');
  },

  openContactExpert(id) {
    const exp = DB.experts.find(e => e.id === id);
    Utils.openModal('modal-contact', `
      <div class="modal">
        <h3>Contacter ${exp.name}</h3>
        <p>Décrivez votre besoin et ${exp.name.split(' ')[0]} vous répondra sous 24h pour planifier un appel découverte gratuit.</p>
        <div class="form-group"><label>Nature de la mission</label><input class="form-control" placeholder="ex. Analyse de défaillance, Audit qualité…"></div>
        <div class="form-group"><label>Durée estimée</label><input class="form-control" placeholder="ex. 3 jours, 2 semaines…"></div>
        <div class="form-group"><label>Votre message</label><textarea class="form-control textarea" placeholder="Décrivez votre problématique, vos contraintes, vos objectifs…"></textarea></div>
        <div class="modal-actions">
          <button class="btn btn-ghost" onclick="Utils.closeModal('modal-contact')">Annuler</button>
          <button class="btn btn-purple" onclick="Utils.closeModal('modal-contact');Utils.toast('📩 Message envoyé à ${exp.name.split(' ')[0]} !')">Envoyer →</button>
        </div>
      </div>
    `);
  },

  showMissionModal(id) {
    const m = DB.missions.find(x => x.id === id);
    if (!m) return;
    Utils.openModal('modal-contact', `
      <div class="modal">
        <h3>${m.title}</h3>
        <p>${m.desc}</p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px">
          <div class="spec-box"><div class="spec-box-label">Budget</div><div style="font-size:13px;color:var(--orange);font-weight:700;margin-top:4px">${m.budget}</div></div>
          <div class="spec-box"><div class="spec-box-label">Deadline</div><div style="font-size:13px;font-weight:600;color:var(--text);margin-top:4px">${m.deadline}</div></div>
        </div>
        <div style="margin-bottom:14px">${m.skills.map(s=>`<span class="expert-tag" style="display:inline-block;margin:3px">${s}</span>`).join('')}</div>
        <div class="modal-actions">
          <button class="btn btn-ghost" onclick="Utils.closeModal('modal-contact')">Fermer</button>
          <button class="btn btn-purple" onclick="Utils.closeModal('modal-contact');Utils.toast('✅ Proposition envoyée !')">Postuler à cette mission</button>
        </div>
      </div>
    `);
  },
};
