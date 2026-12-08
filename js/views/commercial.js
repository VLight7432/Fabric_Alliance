// Unified creation cockpit for RFQs, quotes, orders and invoices.
const CommercialView = {
  activeTab: 'request',
  cases: [],
  orders: [],

  allowedTabs() {
    return App.isProviderRole()
      ? ['quote', 'invoice']
      : ['request', 'order'];
  },

  isRemote() {
    return !App.state.demoMode
      && typeof SupabaseConfig !== 'undefined'
      && SupabaseConfig.isConfigured()
      && typeof API !== 'undefined';
  },

  async render(params = {}) {
    const availableTabs = this.allowedTabs();
    this.activeTab = availableTabs.includes(params.tab)
      ? params.tab
      : availableTabs.includes(this.activeTab)
        ? this.activeTab
        : availableTabs[0];
    await this.loadReferences();
    const root = document.getElementById('view-commercial');
    if (!root) return;
    root.innerHTML = `<div class="inner commercial-view">
      <div class="workspace-context"><div><span class="label-mono">CRÉATION COMMERCIALE</span><strong>Un même cockpit pour formaliser chaque étape</strong><p>Demande de prix, devis, commande et facture, avec traçabilité du dossier.</p></div><span class="context-ref">Référentiel pilote · version 1.0</span></div>
      <div class="page-header">
        <div class="page-header-left"><h1>Créer un document</h1><p>Choisissez le document à créer. Les étapes suivantes réutilisent les données déjà saisies.</p></div>
        <span class="badge badge-teal">Chaîne commerciale</span>
      </div>
      <div class="commercial-stepper" role="tablist">
        ${availableTabs.map((tab, index) => {
          const labels = {
            request: ['Demande de prix', 'Cadrer le besoin'],
            quote: ['Devis', 'Répondre au besoin'],
            order: ['Commande', 'Engager la production'],
            invoice: ['Facture', 'Émettre et suivre'],
          };
          return this.tab(tab, String(index + 1).padStart(2, '0'), ...labels[tab]);
        }).join('')}
      </div>
      <div class="commercial-form-panel">${this.form(this.activeTab)}</div>
    </div>`;
  },

  async loadReferences() {
    this.cases = [];
    this.orders = [];
    if (this.isRemote()) {
      try {
        [this.cases, this.orders] = await Promise.all([
          API.getIndustrialCases({ limit: 50 }),
          API.getOrders({ role: App.isProviderRole() ? 'supplier' : 'buyer', limit: 50 }),
        ]);
      } catch (error) {
        Utils.log('error', 'commercial.load_references', { message: error?.message || String(error) });
        Utils.toast('Références distantes indisponibles : mode local utilisé.', 'info');
      }
    } else {
      this.cases = DemoStore.workflow ? [{
        id: DemoStore.workflow.persistenceId || DemoStore.workflow.id,
        reference: DemoStore.workflow.reference,
        title: DemoStore.workflow.title,
        proposals: DemoStore.workflow.proposals || [],
      }] : [];
      this.orders = DB.orders || [];
    }
  },

  tab(key, number, title, copy) {
    return `<button class="commercial-step ${this.activeTab === key ? 'active' : ''}" role="tab" aria-selected="${this.activeTab === key}" data-commercial-action="tab:${key}">
      <span class="commercial-step-number">${number}</span><span><strong>${title}</strong><small>${copy}</small></span>
    </button>`;
  },

  setTab(tab) {
    if (!this.allowedTabs().includes(tab)) {
      Utils.toast('Ce document n’est pas disponible pour votre rôle.', 'error');
      return;
    }
    this.activeTab = tab;
    void this.render({ tab });
  },

  form(tab) {
    if (tab === 'quote') return this.quoteForm();
    if (tab === 'order') return this.orderForm();
    if (tab === 'invoice') return this.invoiceForm();
    return this.requestForm();
  },

  requestForm() {
    return `    <div class="commercial-form-head"><div><span class="eyebrow">01 · Consultation</span><h2>Créer une demande de prix</h2><p>Décrivez le besoin pour recevoir des propositions comparables.</p></div><span class="badge badge-orange">Acheteur</span></div>
      <div class="form-grid-2">
        ${this.field('Titre du besoin', 'commercial_request_title', 'Ex. 500 supports inox 316L')}
        ${this.field('Procédé', 'commercial_request_process', 'Ex. découpe laser + pliage')}
        ${this.field('Matière / nuance', 'commercial_request_material', 'Ex. inox 316L')}
        ${this.field('Quantité', 'commercial_request_quantity', 'Ex. 1 200 pièces')}
        ${this.field('Échéance', 'commercial_request_deadline', '', 'date')}
        ${this.field('Budget cible HT (€)', 'commercial_request_budget', 'Ex. 21000', 'number')}
      </div>
      ${this.textarea('Description et exigences', 'commercial_request_description', 'Tolérances, contrôles qualité, lots, livraison…')}
      <div class="commercial-form-actions"><button class="btn btn-primary" data-commercial-action="submit:request">Créer la demande de prix</button><span>La demande sera visible dans Capacités & besoins.</span></div>`;
  },

  quoteForm() {
    const options = this.cases.map(item => `<option value="${Utils.safeAttr(item.id)}">${Utils.safeText(item.reference || item.id)} · ${Utils.safeText(item.title)}</option>`).join('');
    return `<div class="commercial-form-head"><div><span class="eyebrow">01 · Proposition</span><h2>Créer un devis</h2><p>Répondez à une demande existante avec un prix, un délai et vos engagements.</p></div><span class="badge badge-teal">Fournisseur</span></div>
      ${this.select('Demande de prix', 'commercial_quote_case', options, options ? '' : 'Aucune demande disponible')}
      <div class="form-grid-2">
        ${this.field('Référence du devis', 'commercial_quote_ref', 'Ex. DEV-2026-001')}
        ${this.field('Montant HT (€)', 'commercial_quote_amount', 'Ex. 18500', 'number')}
        ${this.field('Délai proposé', 'commercial_quote_lead', 'Ex. 6 semaines')}
        ${this.field('Validité du devis', 'commercial_quote_validity', '30 jours')}
      </div>
      ${this.textarea('Engagements et conditions', 'commercial_quote_notes', 'Qualité, livraison, hypothèses et exclusions…')}
      <div class="commercial-form-actions"><button class="btn btn-primary" data-commercial-action="submit:quote" ${options ? '' : 'disabled'}>Enregistrer le devis</button><span>Le devis sera rattaché au dossier industriel sélectionné.</span></div>`;
  },

  orderForm() {
    const cases = this.cases.filter(item => (item.proposals || []).length);
    const options = cases.flatMap(item => (item.proposals || [])
      .filter(proposal => ['accepted', 'shortlisted', 'submitted'].includes(proposal.status))
      .map(proposal => {
        const proposalId = proposal.id || proposal.externalRef;
        const amount = Number(proposal.amount ?? (proposal.amount_cents != null ? proposal.amount_cents / 100 : 0));
        return `<option value="${Utils.safeAttr(`${item.id}::${proposalId}`)}">${Utils.safeText(item.reference || item.id)} · ${Utils.safeText(proposal.externalRef || proposal.id)} · ${Utils.fmtPrice(amount)}</option>`;
      })).join('');
    return `<div class="commercial-form-head"><div><span class="eyebrow">02 · Engagement</span><h2>Créer une commande</h2><p>Transformez un devis accepté en engagement fournisseur.</p></div><span class="badge badge-purple">Acheteur</span></div>
      ${this.select('Devis à engager', 'commercial_order_proposal', options, options ? '' : 'Aucun devis disponible')}
      <div class="form-grid-2">
        ${this.field('Référence commande', 'commercial_order_ref', 'Ex. CMD-2026-001')}
        ${this.field('Quantité', 'commercial_order_quantity', 'Ex. 1200', 'number')}
      </div>
      ${this.textarea('Adresse et instructions de livraison', 'commercial_order_delivery', 'Site, quai, horaires, incoterm…')}
      <div class="commercial-form-actions"><button class="btn btn-primary" data-commercial-action="submit:order" ${options ? '' : 'disabled'}>Créer la commande</button><span>Le devis sélectionné doit déjà être accepté.</span></div>`;
  },

  invoiceForm() {
    const eligible = this.orders.filter(order => !order.invoice && !order.invoiceRef);
    const options = eligible.map(order => `<option value="${Utils.safeAttr(order.id || order.reference)}">${Utils.safeText(order.reference || order.ref)} · ${Utils.fmtPrice(Number(order.gmv_cents != null ? order.gmv_cents / 100 : order.amount || order.gmv || 0))}</option>`).join('');
    return `<div class="commercial-form-head"><div><span class="eyebrow">01 · Facturation</span><h2>Émettre une facture</h2><p>Créez la facture à partir d’une commande livrée ou expédiée.</p></div><span class="badge badge-green">Fournisseur</span></div>
      ${this.select('Commande à facturer', 'commercial_invoice_order', options, options ? '' : 'Aucune commande facturable')}
      <div class="commercial-invoice-summary"><span>TVA par défaut</span><strong>20 %</strong><span>Délai de paiement</span><strong>30 jours après réception</strong></div>
      <div class="commercial-form-actions"><button class="btn btn-primary" data-commercial-action="submit:invoice" ${options ? '' : 'disabled'}>Émettre la facture</button><span>Le montant et le contexte fiscal seront contrôlés côté serveur.</span></div>`;
  },

  field(label, id, placeholder, type = 'text') {
    return `<label class="form-row"><div class="form-label">${label}</div><input class="input" id="${id}" type="${type}" placeholder="${placeholder}"></label>`;
  },

  textarea(label, id, placeholder) {
    return `<label class="form-row full"><div class="form-label">${label}</div><textarea class="textarea" id="${id}" rows="4" placeholder="${placeholder}"></textarea></label>`;
  },

  select(label, id, options, emptyLabel) {
    return `<label class="form-row"><div class="form-label">${label}</div><select class="input" id="${id}">${options || `<option value="">${emptyLabel}</option>`}</select></label>`;
  },

  async submit(kind) {
    try {
      if (kind === 'request') await this.createRequest();
      if (kind === 'quote') await this.createQuote();
      if (kind === 'order') await this.createOrder();
      if (kind === 'invoice') await this.createInvoice();
    } catch (error) {
      Utils.log('error', `commercial.create_${kind}`, { message: error?.message || String(error) });
      Utils.toast(error?.message || 'Le document n’a pas pu être créé.', 'error');
    }
  },

  async createRequest() {
    const title = document.getElementById('commercial_request_title')?.value.trim();
    const process = document.getElementById('commercial_request_process')?.value.trim();
    const material = document.getElementById('commercial_request_material')?.value.trim();
    const quantity = document.getElementById('commercial_request_quantity')?.value.trim();
    const deadline = document.getElementById('commercial_request_deadline')?.value || null;
    const budget = Number(document.getElementById('commercial_request_budget')?.value || 0);
    const description = document.getElementById('commercial_request_description')?.value.trim() || '';
    if (!title || !process || !material || !quantity) throw new Error('Titre, procédé, matière et quantité sont requis.');
    if (this.isRemote()) {
      await API.createProductionNeed({ title, process, material, quantity, description, budget_min: budget || null, budget_max: budget || null, deadline, urgency: 'standard', tags: [process, material], requirements: {} });
      Utils.toast('Demande de prix créée et synchronisée.');
    } else {
      DB.productionNeeds = DB.productionNeeds || [];
      DB.productionNeeds.unshift({ id: `demo-rfq-${Date.now()}`, title, process, material, quantity, deadline: deadline || 'À définir', budgetVal: budget, budget: budget ? `${budget.toLocaleString('fr-FR')} €` : 'Sur devis', desc: description, status: 'à qualifier', proposals: 0 });
      Utils.toast('Demande de prix créée (démo).');
    }
    Router.navigate('capacity');
  },

  async createQuote() {
    const caseId = document.getElementById('commercial_quote_case')?.value;
    const externalRef = document.getElementById('commercial_quote_ref')?.value.trim();
    const amount = Number(document.getElementById('commercial_quote_amount')?.value || 0);
    const leadTime = document.getElementById('commercial_quote_lead')?.value.trim();
    const validity = document.getElementById('commercial_quote_validity')?.value.trim() || '30 jours';
    const notes = document.getElementById('commercial_quote_notes')?.value.trim() || '';
    if (!caseId || !externalRef || !amount || !leadTime) throw new Error('Dossier, référence, montant et délai sont requis.');
    const selectedCase = this.cases.find(item => String(item.id) === String(caseId));
    if (this.isRemote()) {
      await API.upsertCaseProposal(caseId, { externalRef, amount, leadTime, status: 'submitted', payload: { validity, notes } });
      Utils.toast('Devis enregistré dans le dossier.');
    } else {
      selectedCase.proposals = selectedCase.proposals || [];
      selectedCase.proposals.push({ id: externalRef, externalRef, amount, leadTime, status: 'submitted', notes });
      Utils.toast('Devis enregistré (démo).');
    }
    this.setTab('order');
  },

  async createOrder() {
    const selection = document.getElementById('commercial_order_proposal')?.value || '';
    const [caseId, proposalId] = selection.split('::');
    const reference = document.getElementById('commercial_order_ref')?.value.trim();
    const quantity = Number(document.getElementById('commercial_order_quantity')?.value || 1);
    const deliveryAddress = document.getElementById('commercial_order_delivery')?.value.trim() || null;
    const selectedCase = this.cases.find(item => String(item.id) === String(caseId));
    const proposal = selectedCase?.proposals?.find(item => String(item.id || item.externalRef) === String(proposalId));
    if (!caseId || !reference || !proposal) throw new Error('Dossier, référence et devis sélectionné sont requis.');
    if (this.isRemote()) {
      await API.createOrderFromProposal({ caseId, proposalId: proposal.id, reference, quantity, deliveryAddress });
      Utils.toast('Commande créée et synchronisée.');
    } else {
      DB.orders = DB.orders || [];
      DB.orders.unshift({ id: `demo-order-${Date.now()}`, reference, ref: reference, product: selectedCase.title, quantity, amount: proposal.amount, status: 'pending', dossierRef: selectedCase.reference });
      Utils.toast('Commande créée (démo).');
    }
    Router.navigate('orders');
  },

  async createInvoice() {
    const orderId = document.getElementById('commercial_invoice_order')?.value;
    const order = this.orders.find(item => String(item.id || item.reference) === String(orderId));
    if (!order) throw new Error('Commande à facturer introuvable.');
    if (this.isRemote()) {
      await API.createInvoiceFromOrder(order);
      Utils.toast('Facture émise et synchronisée.');
    } else {
      DB.invoices = DB.invoices || [];
      DB.invoices.unshift({ id: `demo-invoice-${Date.now()}`, number: `FAC-${Date.now()}`, orderRef: order.reference || order.ref, amount: Number(order.amount || order.gmv || 0), status: 'issued', issuedAt: new Date().toISOString(), dueAt: new Date(Date.now() + 30 * 86400000).toISOString() });
      Utils.toast('Facture créée (démo).');
    }
    Router.navigate('invoices');
  },
};
