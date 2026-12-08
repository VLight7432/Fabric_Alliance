// js/views/dashboard.js
const DashboardView = {
  remoteLoaded: false,
  remoteOrdersLoaded: false,
  remoteWorkflow: null,

  async syncRemoteData() {
    if (App.state.demoMode || typeof SupabaseConfig === 'undefined' || !SupabaseConfig.isConfigured() || typeof API === 'undefined') {
      this.remoteLoaded = false;
      this.remoteOrdersLoaded = false;
      this.remoteWorkflow = null;
      return;
    }
    const results = await Promise.allSettled([
      API.getOrders({ role: App.isProviderRole() ? 'supplier' : 'buyer', limit: 50 }),
      API.getCapacities({ limit: 6 }),
      API.getExperts({ limit: 6 }),
      API.getNotifications(),
      API.getIndustrialCases({ limit: 1 }),
    ]);
    const [ordersResult, capacitiesResult, expertsResult, notificationsResult, casesResult] = results;
    this.remoteOrdersLoaded = ordersResult.status === 'fulfilled';
    this.remoteWorkflow = casesResult.status === 'fulfilled'
      ? casesResult.value?.[0]?.payload || null
      : null;
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        Utils.log('error', 'dashboard.remote_section', {
          section: ['orders', 'capacities', 'experts', 'notifications', 'industrial_cases'][index],
          message: result.reason?.message || String(result.reason),
        });
      }
    });

    const orders = ordersResult.status === 'fulfilled' ? ordersResult.value : null;
    const capacities = capacitiesResult.status === 'fulfilled' ? capacitiesResult.value : null;
    const experts = expertsResult.status === 'fulfilled' ? expertsResult.value : null;
    const notifications = notificationsResult.status === 'fulfilled' ? notificationsResult.value : null;

    if (orders) {
    DB.orders = orders.map(order => ({
      ...order,
      ref: order.reference,
      product: order.listing?.title || 'Commande industrielle',
      gmv: (order.gmv_cents || 0) / 100,
      amount: (order.gmv_cents || 0) / 100,
    }));
    }
    if (capacities) {
    DB.capacities = capacities.map(capacity => ({
      ...capacity,
      material: capacity.materials || [],
      volume: capacity.monthly_volume || '—',
      priceRange: capacity.price_range || 'Sur devis',
      certif: capacity.certification || 'À qualifier',
      company: capacity.supplier?.company || 'Fournisseur',
      location: capacity.supplier?.location || 'France',
      availability: {
        immediate: 'high',
        two_weeks: 'medium',
        one_month: 'low',
        unavailable: 'unavailable',
      }[capacity.availability] || 'immediate',
    }));
    }
    if (experts) {
    DB.experts = experts.map(expert => ({
      ...expert,
      name: `${expert.profile?.first_name || ''} ${expert.profile?.last_name || ''}`.trim() || expert.profile?.company || 'Expert industriel',
      emoji: 'EX',
      rate: (expert.daily_rate_cents || 0) / 100,
      certif: expert.certifications || [],
      title: expert.title || 'Expert industriel',
      available: expert.availability === 'available',
    }));
    }
    if (notifications) DB.notifications = notifications;
    return results.some(result => result.status === 'fulfilled');
  },

  async render() {
    DemoStore.initialize();
    try {
      this.remoteLoaded = await this.syncRemoteData();
    } catch (error) {
      this.remoteLoaded = false;
      Utils.log('error', 'dashboard.sync', { message: error?.message || String(error) });
      Utils.toast('Données locales utilisées : synchronisation du dashboard indisponible.', 'error');
    }
    const isSup = App.isProviderRole();
    const v = document.getElementById('view-dashboard');
    v.innerHTML = App.state.role === 'expert'
      ? this.expertHTML()
      : isSup ? this.supplierHTML(App.state.role) : this.buyerHTML();
  },
  consultationsBlock(role) {
    const items = DemoStore.consultations(role);
    const actionable = items.filter(item => ['supplier', 'expert'].includes(role)
      ? ['todo', 'sent', 'retained', 'execution'].includes(item.state)
      : ['published', 'compare', 'selected', 'execution'].includes(item.state));
    const visible = actionable.slice(0, 4);
    return `<div class="panel consultation-dashboard dashboard-alerts dashboard-section-spaced">
      <div class="panel-title"><span class="dashboard-title-accent">Consultations à traiter</span><span class="panel-action" data-route="capacity">Centre de suivi →</span></div>
      <div class="consultation-dashboard-summary">${actionable.length} dossier${actionable.length > 1 ? 's' : ''} avec une prochaine action · ${['supplier', 'expert'].includes(role) ? 'répondre, suivre une retenue ou exécuter' : 'qualifier, comparer ou formaliser'}</div>
      ${visible.length ? `<div class="consultation-dashboard-list">${visible.map(item => `<div class="consultation-dashboard-item">
        <div><span class="label-mono">${Utils.safeText(item.reference)}</span><strong>${Utils.safeText(item.title)}</strong><small>${Utils.safeText(item.stateLabel)} · ${item.responses} réponse${item.responses > 1 ? 's' : ''} · ${Utils.safeText(item.deadline)}</small></div>
        <button class="btn btn-primary btn-sm" data-capacity-action="open-consultation:${Utils.safeAttr(item.id)}">Ouvrir</button>
      </div>`).join('')}</div>` : '<div class="empty-state dashboard-empty"><p>Aucune consultation urgente.</p></div>'}
    </div>`;
  },
  ordersSummary(role) {
    DemoStore.initialize();
    const source = ['supplier', 'expert'].includes(role)
      ? (this.remoteOrdersLoaded ? (DB.orders || []) : (DB.orders || []).filter(order => order.demoSupplierId === DemoStore.account(role).id))
      : (DB.orders || []);
    const metrics = OrdersModel.metrics(source);
    return `<div class="panel dashboard-orders-summary">
      <div class="panel-title"><span class="dashboard-title-accent">Suivi commandes</span><span class="panel-action" data-route="orders">Ouvrir le cockpit →</span></div>
      <div class="dashboard-order-kpis"><div><strong>${metrics.inProgress}</strong><span>En cours</span></div><div><strong>${metrics.toValidate}</strong><span>À valider</span></div><div><strong>${metrics.risk}</strong><span>Retard / risque</span></div><div><strong>${metrics.delivered}</strong><span>Livrées</span></div><div><strong>${Math.round(metrics.committed).toLocaleString('fr-FR')}€</strong><span>Engagé</span></div></div>
    </div>`;
  },
  buyerHTML() {
    DemoStore.initialize();
    const orders = DB.orders || [];
    const spend = orders.reduce((total, order) => total + Number(order.gmv || 0), 0);
    const activeMissions = (DB.missions || []).filter(mission => mission.status !== 'completed').length;
    const openCapacityProposals = (DB.capacityProposals || []).filter(proposal => proposal.status === 'submitted').length;
    const pilot = DemoStore.pilotKpis();
    const dossier = this.remoteWorkflow || DemoStore.workflow;
    const workflowStatus = this.remoteWorkflow
      ? (typeof WorkflowView !== 'undefined' ? WorkflowView.statusLabels[dossier.order?.status || dossier.status] : null) || 'À traiter'
      : DemoStore.workflowStatusLabel();
    const tasks = DemoStore.dashboardTasks('buyer', this.remoteWorkflow);
    const dossierSteps = ['rfq', 'quote', 'confirmed', 'in_production', 'quality_control', 'shipped', 'delivered'];
    const dossierDone = dossier.quote.status === 'accepted' ? 2 : dossier.quote.status === 'submitted' ? 1 : 0;
    const orderStep = dossier.order.status;
    const orderStepIndex = { confirmed: 2, in_production: 3, quality_control: 4, shipped: 5, delivered: 6, disputed: 5 }[orderStep] || 0;
    const dossierProgress = Math.round(((Math.max(dossierDone, orderStepIndex) + 1) / dossierSteps.length) * 100);
    return `<div class="inner dashboard dashboard-buyer">
      <div class="workspace-context"><div><span class="label-mono">ENVIRONNEMENT DE PILOTAGE</span><strong>Mon entreprise · Opérations industrielles</strong><p>Vue acheteur · données actualisées à l’ouverture de session</p></div><span class="context-ref">Référentiel actif · ${new Date().toLocaleDateString('fr-FR')}</span></div>
      <div class="page-header"><div class="page-header-left"><h1>Mon espace acheteur</h1><p>Pilotez vos achats, vos besoins de production et vos missions d’expertise.</p></div><button class="btn btn-primary" data-route="post-need">+ Nouveau besoin</button></div>
      ${this.ordersSummary('buyer')}
      <div class="kpi-grid">
        <div class="kpi-card kpi-orange"><div class="kpi-label">Commandes</div><div class="kpi-val">${orders.length}</div><div class="kpi-delta">${this.remoteLoaded ? 'Données synchronisées' : 'Historique démo'}</div></div>
        <div class="kpi-card kpi-teal"><div class="kpi-label">Volume d'achats</div><div class="kpi-val">${Math.round(spend).toLocaleString('fr-FR')}€</div><div class="kpi-delta">GMV cumulé</div></div>
        <div class="kpi-card kpi-purple"><div class="kpi-label">Missions actives</div><div class="kpi-val">${activeMissions}</div><div class="kpi-delta">Cadrage et livrables</div></div>
        <div class="kpi-card kpi-green"><div class="kpi-label">Réponses à comparer</div><div class="kpi-val">${dossier.proposals.filter(p => p.status === 'submitted').length + openCapacityProposals}</div><div class="kpi-delta neutral">Prix · délai · qualité</div></div>
      </div>
      <div class="panel pilot-kpi-panel"><div class="panel-title"><span class="dashboard-title-accent teal">Pilote faisabilité · Capacités de production</span><span class="panel-action" data-route="capacity">Ouvrir le matching →</span></div>
        <div class="pilot-kpis">
          <div><strong>${pilot.qualified}</strong><span>Besoins qualifiés</span></div>
          <div><strong>${pilot.compatible}</strong><span>Fournisseurs compatibles</span></div>
          <div><strong>${pilot.consultations}</strong><span>Consultations ≥2 réponses</span></div>
          <div><strong>${pilot.conversionRate}%</strong><span>Taux de conversion</span></div>
        </div>
      </div>
      ${this.consultationsBlock('buyer')}
      <div class="panel action-panel dashboard-priority"><div class="panel-title">Prochaines actions <span class="panel-action">Priorisées par échéance</span></div>
        ${this.tasksList(tasks)}
      </div>
      <div class="grid-2 dashboard-section-spaced">
        <div class="panel dashboard-card-link" data-route="marketplace">
          <div class="panel-title">Marketplace <span class="panel-action">Explorer →</span></div>
          <p class="dashboard-card-copy">${DB.listings.length.toLocaleString('fr-FR')} produits industriels disponibles${this.remoteLoaded ? '.' : ' en démo.'} Composants, outillage, matières premières.</p>
          <div class="dashboard-chip-list">${['Mécanique','Métallurgie','Électrique','Hydraulique'].map(c=>`<span class="chip dashboard-chip">${c}</span>`).join('')}</div>
        </div>
        <div class="panel dashboard-card-link" data-route="capacity">
          <div class="panel-title"><span class="dashboard-title-accent teal">Capacités production</span> <span class="panel-action">Voir →</span></div>
          <p class="dashboard-card-copy">Connectez vos besoins aux capacités disponibles : tournage, découpe, injection, bobinage…</p>
          <div class="dashboard-capacity-list">${DB.capacities.slice(0,2).map(c=>`<div class="dashboard-capacity-item"><div class="dashboard-capacity-emoji">${c.emoji}</div><div class="dashboard-capacity-title">${c.title.substring(0,28)}…</div>${Utils.availBadge(c.availability)}</div>`).join('')}</div>
        </div>
      </div>
      <div class="panel dashboard-card-link" data-route="expertise">
        <div class="panel-title"><span class="dashboard-title-accent purple">Expertise technique</span> <span class="panel-action">Trouver un expert →</span></div>
        <div class="dashboard-experts-list">
          ${DB.experts.slice(0,4).map(e=>`<div class="dashboard-expert-item">
            <div class="dashboard-expert-emoji">${e.emoji}</div>
            <div class="dashboard-expert-name">${e.name}</div>
            <div class="dashboard-expert-title">${e.title.substring(0,30)}…</div>
            <div class="dashboard-expert-rate">${e.rate.toLocaleString('fr')}€/j</div>
          </div>`).join('')}
        </div>
      </div>
      <div class="panel dashboard-workflow" data-route="workflow">
        <div class="panel-title"><span class="dashboard-title-accent teal">Dossier industriel en cours</span> <span class="panel-action">Suivre le dossier →</span></div>
        <p class="dashboard-workflow-copy">${Utils.safeText(dossier.title)} · ${Utils.safeText(workflowStatus)} · ${dossierProgress}% du parcours complété</p>
        <div class="dashboard-progress progress-${dossierProgress}"><div></div></div>
        <div class="dashboard-workflow-badges">
          <span class="badge badge-teal">${Utils.safeText(dossier.reference)}</span>
          <span class="badge badge-gray">${Utils.safeText(dossier.need.quantity)} · ${Utils.safeText(dossier.need.material)}</span>
          <span class="badge badge-gray">${Utils.safeText(WorkflowView.statusLabels[dossier.order.status] || 'Devis à traiter')}</span>
        </div>
      </div>
      <div class="panel">
        <div class="panel-title">Commandes récentes <span class="panel-action" data-route="orders">Tout voir →</span></div>
        <div class="table-wrap"><table><tr><th>Réf.</th><th>Produit</th><th>Montant</th><th>Statut</th></tr>
        ${DB.orders.slice(0,3).map(o=>`<tr><td class="dashboard-orders-table-ref">${o.ref}</td><td>${o.product}</td><td class="dashboard-orders-table-amount">${o.gmv.toLocaleString('fr')}€</td><td><span class="status-badge ${o.status}">${{pending:'En attente',progress:'En transit',done:'Livré'}[o.status]}</span></td></tr>`).join('')}
        </table></div>
      </div>
    </div>`;
  },
  expertHTML() {
    DemoStore.initialize();
    const tasks = DemoStore.dashboardTasks('supplier', this.remoteWorkflow);
    const workflow = this.remoteWorkflow || DemoStore.workflow;
    return `<div class="inner dashboard dashboard-expert">
      <div class="workspace-context"><div><span class="label-mono">ENVIRONNEMENT DE PILOTAGE</span><strong>Mon activité d’expertise</strong><p>Vue expert · missions, propositions et livrables</p></div><span class="context-ref">Référentiel actif · ${new Date().toLocaleDateString('fr-FR')}</span></div>
      <div class="page-header"><div class="page-header-left"><h1>Mon espace expert</h1><p>Développez votre activité d’expertise, vos missions et vos livrables.</p></div><button class="btn btn-purple" data-route="post-expert">+ Gérer mon profil expert</button></div>
      <div class="kpi-grid">
        <div class="kpi-card kpi-purple"><div class="kpi-label">Profil expert</div><div class="kpi-val">${DB.experts.some(expert => expert.ownerId === DemoStore.account('expert').id) ? 'Actif' : 'À compléter'}</div><div class="kpi-delta">Qualification et preuves</div></div>
        <div class="kpi-card kpi-green"><div class="kpi-label">Missions ouvertes</div><div class="kpi-val">${(DB.missions || []).filter(mission => mission.status !== 'completed').length}</div><div class="kpi-delta">Opportunités disponibles</div></div>
        <div class="kpi-card kpi-orange"><div class="kpi-label">Propositions</div><div class="kpi-val">${(DB.missionRequests || []).filter(proposal => proposal.expertId === DemoStore.account('expert').id).length}</div><div class="kpi-delta">À suivre</div></div>
        <div class="kpi-card kpi-teal"><div class="kpi-label">Action dossier</div><div class="kpi-val">${DemoStore.workflowNeedsAction('supplier') ? '1' : '0'}</div><div class="kpi-delta">${Utils.safeText(DemoStore.workflowStatusLabel())}</div></div>
      </div>
      <div class="panel action-panel dashboard-priority"><div class="panel-title">Prochaines actions <span class="panel-action">Priorisées par échéance</span></div>${this.tasksList(tasks)}</div>
      <div class="grid-2 dashboard-expert-section">
        <div class="panel dashboard-rfq" data-route="workflow"><div class="panel-title"><span class="dashboard-title-accent purple">Dossier d’expertise</span><span class="panel-action">Ouvrir →</span></div><p class="dashboard-rfq-copy">${Utils.safeText(DemoStore.workflowStatusLabel())} · ${Utils.safeText(workflow.nextAction?.supplier || 'Suivez vos missions et vos livrables.')}</p><div class="dashboard-workflow-badges"><span class="badge badge-purple">${Utils.safeText(workflow.reference)}</span><span class="badge badge-gray">${Utils.safeText(workflow.title)}</span></div></div>
        <div class="panel"><div class="panel-title">Accès rapides</div><button class="btn btn-purple btn-full btn-sm" data-route="expertise">Voir les missions ouvertes</button><button class="btn btn-ghost btn-full btn-sm" data-route="messages">Ouvrir les messages</button></div>
      </div>
    </div>`;
  },
  supplierHTML(role = 'supplier') {
    const expert = role === 'expert';
    DemoStore.initialize();
    const supplierOrders = this.remoteOrdersLoaded
      ? (DB.orders || [])
      : (DB.orders || []).filter(order => order.demoSupplierId === DemoStore.supplier.id);
    const supplierGmv = supplierOrders.reduce((total, order) => total + Number(order.gmv || 0), 0);
    const pendingProposals = (DB.capacityProposals || []).filter(proposal => proposal.status === 'submitted').length;
    const workflow = this.remoteWorkflow || DemoStore.workflow;
    const workflowStatus = this.remoteWorkflow
      ? (typeof WorkflowView !== 'undefined' ? WorkflowView.statusLabels[workflow.order?.status || workflow.status] : null) || 'À traiter'
      : DemoStore.workflowStatusLabel();
    const supplierAction = this.remoteWorkflow
      ? Boolean(
        workflow.dispute?.status === 'open'
        || workflow.quote?.status === 'pending'
        || ['confirmed', 'in_production'].includes(workflow.order?.status)
        || (workflow.order?.status === 'quality_control'
          && workflow.quality?.status !== 'submitted')
      )
      : DemoStore.workflowNeedsAction('supplier');
    const tasks = DemoStore.dashboardTasks('supplier', this.remoteWorkflow);
    return `<div class="inner dashboard dashboard-supplier">
      <div class="workspace-context"><div><span class="label-mono">ENVIRONNEMENT DE PILOTAGE</span><strong>Mon atelier · Opérations industrielles</strong><p>Vue fournisseur · engagements, capacités et preuves d’exécution</p></div><span class="context-ref">Référentiel actif · ${new Date().toLocaleDateString('fr-FR')}</span></div>
      <div class="page-header"><div class="page-header-left"><h1>${expert ? 'Mon espace expert' : 'Mon espace fournisseur'}</h1><p>${expert ? 'Développez votre activité d’expertise, vos missions et vos livrables.' : 'Suivez vos capacités, vos propositions et l’exécution de vos commandes.'}</p></div><button class="btn ${expert ? 'btn-purple' : 'btn-teal'}" data-route="${expert ? 'post-expert' : 'post-capacity'}">+ ${expert ? 'Gérer mon profil expert' : 'Nouvelle capacité'}</button></div>
      ${this.ordersSummary('supplier')}
      <div class="kpi-grid">
        <div class="kpi-card kpi-orange"><div class="kpi-label">GMV commandes${this.remoteLoaded ? '' : ' démo'}</div><div class="kpi-val">${Math.round(supplierGmv).toLocaleString('fr-FR')}€</div><div class="kpi-delta">${supplierOrders.length} commande${supplierOrders.length > 1 ? 's' : ''}</div></div>
        <div class="kpi-card kpi-green"><div class="kpi-label">Net estimé</div><div class="kpi-val">${Math.round(supplierGmv * 0.83).toLocaleString('fr-FR')}€</div><div class="kpi-delta">Après commission 17%</div></div>
        <div class="kpi-card kpi-teal"><div class="kpi-label">Propositions en attente</div><div class="kpi-val">${pendingProposals + (workflow.proposals || []).filter(p => p.status === 'submitted').length}</div><div class="kpi-delta">Décision acheteur</div></div>
        <div class="kpi-card kpi-purple"><div class="kpi-label">Action dossier</div><div class="kpi-val">${supplierAction ? '1' : '0'}</div><div class="kpi-delta">${Utils.safeText(workflowStatus)}</div></div>
      </div>
      ${this.consultationsBlock('supplier')}
      <div class="panel action-panel dashboard-priority"><div class="panel-title">Prochaines actions <span class="panel-action">Priorisées par échéance</span></div>
        ${this.tasksList(tasks)}
      </div>
      <div class="grid-2 dashboard-supplier-section">
        <div class="panel"><div class="panel-title">Commandes à traiter</div>
          <div class="dashboard-supplier-orders">
            ${supplierOrders.slice(0, 3).map(order => `<div class="dashboard-supplier-order ${order.status === 'accepted' ? 'accepted' : 'in-transit'}">
              <div class="dashboard-supplier-order-head"><span class="dashboard-supplier-order-product">${Utils.safeText(order.product || order.listing?.title || 'Commande')}</span><span class="status-badge ${order.status === 'accepted' ? 'pending' : 'progress'}">${order.status === 'accepted' ? 'À expédier' : 'En transit'}</span></div>
              <div class="dashboard-supplier-order-meta">${Utils.safeText(order.ref || order.reference || '')} · ${Utils.fmtPrice(Number(order.gmv || order.gmv_cents / 100 || 0))}</div>
              <div class="dashboard-supplier-order-action">${order.status === 'accepted' || order.status === 'confirmed'
                ? (order.workflowId || order.dossierRef
                  ? `<button class="btn btn-teal btn-sm" data-order-action="workflow" data-order-ref="${Utils.safeAttr(order.ref || order.reference)}">Ouvrir le workflow</button>`
                  : `<button class="btn btn-teal btn-sm" data-order-action="ship" data-order-ref="${Utils.safeAttr(order.ref || order.reference)}">Marquer expédiée</button>`)
                : `<button class="btn btn-primary btn-sm" data-order-action="invoice" data-order-ref="${Utils.safeAttr(order.ref || order.reference)}">Émettre facture</button>`}</div>
            </div>`).join('') || '<div class="empty-state dashboard-empty-supplier"><p>Aucune commande à traiter.</p></div>'}
          </div>
        </div>
        <div class="panel"><div class="panel-title">Mes capacités publiées <span class="panel-action" data-route="capacity">Gérer →</span></div>
          ${DB.capacities.slice(0,2).map(c=>`<div class="dashboard-capacity-published">
            <div class="dashboard-capacity-head"><span class="dashboard-capacity-published-emoji">${c.emoji}</span><div><div class="dashboard-capacity-published-title">${c.title}</div><div class="dashboard-capacity-published-price">${c.priceRange}</div></div></div>
            ${Utils.availBadge(c.availability)}
          </div>`).join('')}
          <button class="btn btn-teal btn-full btn-sm dashboard-add-capacity" data-route="post-capacity">+ Ajouter une capacité</button>
        </div>
      </div>
      <div class="panel dashboard-rfq" data-route="workflow">
        <div class="panel-title"><span class="dashboard-title-accent teal">Dossier RFQ à traiter</span> <span class="panel-action">Ouvrir →</span></div>
        <p class="dashboard-rfq-copy">${Utils.safeText(workflowStatus)} · ${Utils.safeText(workflow.nextAction?.supplier || 'Suivez le devis, la production, les preuves qualité et la livraison.')}</p>
        <div class="dashboard-workflow-badges">
          <span class="badge badge-orange">${Utils.safeText(workflow.reference)}</span>
          <span class="badge badge-gray">${Utils.safeText(workflow.title)}</span>
        </div>
      </div>
    </div>`;
  },
  tasksList(tasks) {
    return tasks.length
      ? `<div class="action-list">${tasks.map((task, index) => `<div class="action-row"><span class="action-index">${String(index + 1).padStart(2, '0')}</span><div><strong>${Utils.safeText(task.title)}</strong><small>${Utils.safeText(task.detail)}</small></div><button class="btn btn-ghost btn-sm" data-route="${Utils.safeAttr(task.route)}">${Utils.safeText(task.label)}</button></div>`).join('')}</div>`
      : '<div class="empty-state dashboard-empty-tasks"><div class="empty-icon">✓</div><p>Toutes les tâches sont traitées.</p></div>';
  }
};
