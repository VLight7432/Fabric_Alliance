// js/views/capacity.js — Module Capacités de Production

const CapacityView = {
  activeTab: 'capacities',
  filterSector: 'all',

  render() {
    const v = document.getElementById('view-capacity');
    v.innerHTML = `
      <div class="inner">
        <!-- HERO -->
        <div class="capacity-hero">
          <div>
            <h2>Capacités de <span>Production</span></h2>
            <p>Connectez vos besoins de production aux capacités disponibles des sous-traitants industriels français. Matching intelligent par procédé, matière et disponibilité.</p>
            <div style="display:flex;gap:10px;margin-top:18px;flex-wrap:wrap">
              <button class="btn btn-teal" onclick="CapacityView.showTab('capacities')">⚙️ Voir les capacités</button>
              <button class="btn btn-ghost" onclick="CapacityView.showTab('needs')">📋 Besoins en cours</button>
              <button class="btn btn-primary" onclick="Router.navigate('post-capacity')">+ Publier ma capacité</button>
            </div>
          </div>
          <div style="display:flex;gap:16px;flex-shrink:0">
            <div style="text-align:center;padding:16px 20px;background:var(--teal-soft);border:1px solid rgba(14,165,200,.25);border-radius:var(--radius)">
              <div style="font-family:var(--font-display);font-size:22px;font-weight:700;color:var(--teal)">${DB.capacities.length}</div>
              <div class="label-mono" style="margin-top:4px">Capacités actives</div>
            </div>
            <div style="text-align:center;padding:16px 20px;background:var(--orange-soft);border:1px solid var(--orange-border);border-radius:var(--radius)">
              <div style="font-family:var(--font-display);font-size:22px;font-weight:700;color:var(--orange)">${DB.productionNeeds.length}</div>
              <div class="label-mono" style="margin-top:4px">Besoins ouverts</div>
            </div>
          </div>
        </div>

        <!-- FILTER BAR -->
        <div class="market-bar">
          <div class="search-wrap">
            <span class="search-icon">🔍</span>
            <input type="text" id="cap-search" placeholder="Procédé, matière, machine, localisation…" oninput="CapacityView.applyFilters()">
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap" id="cap-chips">
            <div class="chip teal active" onclick="CapacityView.setSector('all',this)">Tous secteurs</div>
            <div class="chip teal" onclick="CapacityView.setSector('Mécanique',this)">Mécanique</div>
            <div class="chip teal" onclick="CapacityView.setSector('Chaudronnerie',this)">Chaudronnerie</div>
            <div class="chip teal" onclick="CapacityView.setSector('Plasturgie',this)">Plasturgie</div>
            <div class="chip teal" onclick="CapacityView.setSector('Électrique',this)">Électrique</div>
          </div>
        </div>

        <!-- TABS -->
        <div class="tabs">
          <div class="tab active" id="tab-cap-capacities" onclick="CapacityView.showTab('capacities',this)">
            ⚙️ Capacités disponibles <span style="font-family:var(--font-mono);font-size:10px;margin-left:4px;color:var(--teal)">${DB.capacities.length}</span>
          </div>
          <div class="tab" id="tab-cap-needs" onclick="CapacityView.showTab('needs',this)">
            📋 Besoins de production <span style="font-family:var(--font-mono);font-size:10px;margin-left:4px;color:var(--orange)">${DB.productionNeeds.length}</span>
          </div>
          <div class="tab" id="tab-cap-matching" onclick="CapacityView.showTab('matching',this)">
            🤝 Matching automatique
          </div>
        </div>

        <!-- CONTENT AREA -->
        <div id="cap-content"></div>
      </div>
    `;
    this.showTab('capacities');
  },

  showTab(tab) {
    this.activeTab = tab;
    ['capacities','needs','matching'].forEach(t => {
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
    } else {
      this.renderMatching();
    }
  },

  renderCapacities(data) {
    const el = document.getElementById('cap-content');
    if (!data.length) {
      el.innerHTML = `<div class="empty-state"><div class="empty-icon">⚙️</div><h3>Aucune capacité trouvée</h3><p>Modifiez vos critères ou publiez votre propre capacité</p><button class="btn btn-teal" onclick="Router.navigate('post-capacity')">+ Publier une capacité</button></div>`;
      return;
    }
    el.innerHTML = `<div class="grid-2">${data.map(c => {
      const company = c.company || c.supplier || 'Mon atelier';
      const emoji   = c.emoji || '🏭';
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
      <div class="capacity-card" onclick="CapacityView.showDetail(${c.id})">
        <div class="capacity-card-header">
          <div class="avatar avatar-md">${emoji}</div>
          <div style="flex:1;min-width:0">
            <div class="capacity-card-title">${c.title || 'Capacité'}</div>
            <div class="capacity-card-company">🏭 ${company} · 📍 ${location}</div>
          </div>
          <span class="badge badge-teal">${certif}</span>
        </div>
        <div class="capacity-card-body">
          <div class="capacity-spec-row">
            <span class="capacity-spec">⚙️ ${machineLabel}</span>
            <span class="capacity-spec">📐 ${dims}</span>
            <span class="capacity-spec">📦 ${volume}</span>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">
            ${material.map(m => `<span class="chip" style="font-size:10px;padding:3px 10px">${m}</span>`).join('')}
          </div>
          <div style="font-size:12px;color:var(--text2);line-height:1.6">${descPreview}</div>
        </div>
        <div class="capacity-card-footer">
          ${Utils.availBadge(c.availability)}
          <div style="display:flex;align-items:center;gap:10px">
            <span style="font-family:var(--font-display);font-size:14px;font-weight:700;color:var(--orange)">${priceRange}</span>
            <button class="btn btn-teal btn-sm" onclick="event.stopPropagation();CapacityView.showDetail(${c.id})">Détail →</button>
          </div>
        </div>
      </div>
    `;
    }).join('')}</div>`;
  },

  renderNeeds(data) {
    const el = document.getElementById('cap-content');
    if (!data.length) {
      el.innerHTML = `<div class="empty-state"><div class="empty-icon">📋</div><h3>Aucun besoin ouvert</h3><p>Publiez votre besoin de production pour recevoir des propositions</p><button class="btn btn-primary" onclick="Router.navigate('post-need')">+ Publier un besoin</button></div>`;
      return;
    }
    el.innerHTML = `
      <div style="display:flex;justify-content:flex-end;margin-bottom:16px">
        <button class="btn btn-primary btn-sm" onclick="Router.navigate('post-need')">+ Publier mon besoin</button>
      </div>
      <div class="grid-2">${data.map(n => `
        <div class="need-card" onclick="CapacityView.showNeedDetail(${n.id})">
          <div class="need-card-header">
            <div>
              <div class="need-card-title">${n.emoji} ${n.title}</div>
              <div class="need-card-company">🏭 ${n.company} · 📍 ${n.location}</div>
            </div>
            ${Utils.urgencyBadge(n.urgency)}
          </div>
          <div class="need-card-desc">${n.desc.substring(0,110)}…</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">
            ${n.tags.map(t => `<span class="badge badge-gray">${t}</span>`).join('')}
          </div>
          <div class="need-card-footer">
            <div>
              <div class="need-deadline">📅 Deadline : ${n.deadline}</div>
              <div style="font-size:11px;color:var(--text3);font-family:var(--font-mono);margin-top:2px">Procédé : ${n.process}</div>
            </div>
            <div class="need-budget">${n.budget}</div>
          </div>
        </div>
    `).join('')}</div>`;
  },

  renderMatching() {
    const el = document.getElementById('cap-content');
    // Simple matching: needs × capacities by process keywords
    const matches = [];
    DB.productionNeeds.forEach(need => {
      DB.capacities.forEach(cap => {
        const processMatch = cap.title.toLowerCase().includes(need.process.toLowerCase().split(' ')[0]) ||
                             need.process.toLowerCase().includes(cap.sector.toLowerCase().split(' ')[0]);
        const materialMatch = cap.material.some(m => need.material.toLowerCase().includes(m.toLowerCase()));
        if (processMatch || materialMatch) {
          const score = (processMatch ? 50 : 0) + (materialMatch ? 40 : 0) + (cap.availability === 'high' ? 10 : 0);
          matches.push({ need, cap, score });
        }
      });
    });
    matches.sort((a,b) => b.score - a.score);

    if (!matches.length) {
      el.innerHTML = `<div class="empty-state"><div class="empty-icon">🤝</div><h3>Aucun matching pour l'instant</h3><p>Ajoutez des besoins et des capacités pour activer le matching automatique</p></div>`;
      return;
    }

    el.innerHTML = `
      <div class="info-box teal" style="margin-bottom:20px">
        <strong>🤖 Matching automatique</strong> — IndustrialFlex analyse vos besoins et les capacités disponibles pour suggérer les meilleures correspondances selon le procédé, la matière et la disponibilité.
      </div>
      <div style="display:flex;flex-direction:column;gap:14px">
        ${matches.slice(0,6).map(m => `
          <div class="card" style="display:grid;grid-template-columns:1fr auto 1fr auto;align-items:center;gap:16px;padding:18px">
            <div>
              <div class="label-mono" style="margin-bottom:6px">BESOIN</div>
              <div style="font-family:var(--font-display);font-size:14px;font-weight:700;margin-bottom:3px">${m.need.emoji} ${m.need.title}</div>
              <div style="font-size:11px;color:var(--text2)">${m.need.company} · ${m.need.location}</div>
              <div style="margin-top:8px">${Utils.urgencyBadge(m.need.urgency)}</div>
            </div>
            <div style="text-align:center;padding:0 8px">
              <div class="match-score" style="flex-direction:column;gap:2px">
                <div class="score-val">${m.score}%</div>
                <div class="score-lbl">MATCH</div>
              </div>
              <div style="font-size:18px;margin-top:8px;color:var(--teal)">⇄</div>
            </div>
            <div>
              <div class="label-mono" style="margin-bottom:6px">CAPACITÉ</div>
              <div style="font-family:var(--font-display);font-size:14px;font-weight:700;margin-bottom:3px">${m.cap.emoji} ${m.cap.title}</div>
              <div style="font-size:11px;color:var(--text2)">${m.cap.company} · ${m.cap.location}</div>
              <div style="margin-top:8px">${Utils.availBadge(m.cap.availability)}</div>
            </div>
            <div>
              <button class="btn btn-teal btn-sm" onclick="CapacityView.openContactModal('${m.cap.company}','${m.need.title}')">Mettre en relation →</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  },

  showDetail(id) {
    const cap = DB.capacities.find(c => c.id === id);
    if (!cap) return;
    const v = document.getElementById('view-capacity-detail');
    v.innerHTML = `
      <div class="inner">
        <div class="back-btn" onclick="Router.navigate('capacity')">← Retour aux capacités</div>
        <div class="capacity-detail-layout">
          <div>
            <div style="display:flex;align-items:center;gap:16px;margin-bottom:20px">
              <div class="avatar avatar-lg">${cap.emoji}</div>
              <div>
                <div class="label-mono" style="margin-bottom:6px">${cap.sector} · ${cap.location}</div>
                <h1 style="font-family:var(--font-display);font-size:24px;font-weight:800;letter-spacing:-.5px;margin-bottom:6px">${cap.title}</h1>
                <div style="font-size:14px;color:var(--text2)">🏭 ${cap.company}</div>
              </div>
            </div>
            <div class="capacity-specs-grid">
              ${cap.specs.map(s => `<div class="spec-box"><div class="spec-box-label">${s[0]}</div><div class="spec-box-val">${s[1]}</div></div>`).join('')}
            </div>
            <div class="section-divider">Description</div>
            <p style="font-size:13px;color:var(--text2);line-height:1.7;margin-bottom:18px">${cap.desc}</p>
            <div class="section-divider">Matières acceptées</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px">
              ${cap.material.map(m => `<span class="skill-pill primary">${m}</span>`).join('')}
            </div>
            <div class="section-divider">Créneaux disponibles (Mars 2026)</div>
            <div class="avail-calendar">
              ${['L','M','M','J','V','S','D'].map(d=>`<div class="avail-day header">${d}</div>`).join('')}
              ${Array.from({length:31},(_,i)=>{
                const d = i+1;
                const slot = cap.slots.includes(`2026-03-${String(d).padStart(2,'0')}`);
                const cls = slot ? 'free' : (d%7===0||d%7===6 ? 'busy' : Math.random()>.6?'partial':'busy');
                return `<div class="avail-day ${cls}" title="${d} mars">${d}</div>`;
              }).join('')}
            </div>
            <div style="display:flex;gap:14px;margin-top:8px;font-size:11px;font-family:var(--font-mono);color:var(--text3)">
              <span><span style="color:var(--green)">■</span> Disponible</span>
              <span><span style="color:var(--orange)">■</span> Partiel</span>
              <span><span style="color:var(--red)">■</span> Occupé</span>
            </div>
          </div>
          <div>
            <div class="buy-panel">
              <div class="label-mono" style="margin-bottom:8px">TARIF HORAIRE</div>
              <div class="buy-price">${cap.priceRange}</div>
              <div style="font-size:12px;color:var(--text3);margin-bottom:18px">Hors transport & outillage</div>
              ${Utils.availBadge(cap.availability)}
              <div style="margin:16px 0">
                <div class="info-box orange">
                  <strong>💡 Commission IndustrialFlex</strong><br>
                  17% sur la valeur de la prestation, prélevés à la validation de livraison.
                </div>
              </div>
              <button class="btn btn-teal btn-full btn-lg" onclick="CapacityView.openContactModal('${cap.company}','votre besoin')">
                📩 Contacter ${cap.company}
              </button>
              <button class="btn btn-primary btn-full" style="margin-top:10px" onclick="Router.navigate('post-need')">
                + Publier un besoin correspondant
              </button>
              <div class="trust-badges" style="margin-top:16px">
                <div class="trust-item"><span class="trust-icon">🏅</span>${cap.certif}</div>
                <div class="trust-item"><span class="trust-icon">🔒</span>Paiement sécurisé Stripe</div>
                <div class="trust-item"><span class="trust-icon">🛡️</span>Garantie litiges 30 jours</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    Router.showView('capacity-detail');
  },

  showNeedDetail(id) {
    const need = DB.productionNeeds.find(n => n.id === id);
    if (!need) return;
    Utils.openModal('modal-contact', `
      <div class="modal">
        <h3>${need.emoji} ${need.title}</h3>
        <p>${need.desc}</p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px">
          <div class="spec-box"><div class="spec-box-label">Procédé</div><div style="font-size:13px;font-weight:600;color:var(--text);margin-top:4px">${need.process}</div></div>
          <div class="spec-box"><div class="spec-box-label">Matière</div><div style="font-size:13px;font-weight:600;color:var(--text);margin-top:4px">${need.material}</div></div>
          <div class="spec-box"><div class="spec-box-label">Quantité</div><div style="font-size:13px;font-weight:600;color:var(--text);margin-top:4px">${need.quantity}</div></div>
          <div class="spec-box"><div class="spec-box-label">Budget</div><div style="font-size:13px;font-weight:600;color:var(--orange);margin-top:4px">${need.budget}</div></div>
        </div>
        <div class="modal-actions">
          <button class="btn btn-ghost" onclick="Utils.closeModal('modal-contact')">Fermer</button>
          <button class="btn btn-teal" onclick="Utils.closeModal('modal-contact');Utils.toast('📩 Proposition envoyée !')">Proposer ma capacité</button>
        </div>
      </div>
    `);
  },

  openContactModal(company, need) {
    Utils.openModal('modal-contact', `
      <div class="modal">
        <h3>Contacter ${company}</h3>
        <p>Envoyez votre demande de devis pour <strong>${need}</strong>. L'équipe vous répondra sous 24h.</p>
        <div class="form-group"><label>Votre besoin détaillé</label><textarea class="form-control textarea" placeholder="Décrivez votre besoin, quantités, délais souhaités, tolérances…"></textarea></div>
        <div class="form-group"><label>Fichiers joints (plan, DXF…)</label><input class="form-control" type="text" placeholder="Déposez vos fichiers ici ou collez un lien"></div>
        <div class="modal-actions">
          <button class="btn btn-ghost" onclick="Utils.closeModal('modal-contact')">Annuler</button>
          <button class="btn btn-teal" onclick="Utils.closeModal('modal-contact');Utils.toast('📩 Demande de devis envoyée !')">Envoyer la demande</button>
        </div>
      </div>
    `);
  },
};
