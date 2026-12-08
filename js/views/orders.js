// js/views/orders.js — suivi d'exécution des commandes

const OrdersModel = {
  statuses: {
    pending: { label: 'À valider', className: 'pending' },
    accepted: { label: 'Acceptée', className: 'progress' },
    confirmed: { label: 'Engagée', className: 'progress' },
    in_production: { label: 'En production', className: 'progress' },
    quality_control: { label: 'Contrôle qualité', className: 'progress' },
    shipped: { label: 'Expédiée', className: 'progress' },
    progress: { label: 'En transit', className: 'progress' },
    delivered: { label: 'Livrée', className: 'done' },
    done: { label: 'Clôturée', className: 'done' },
    disputed: { label: 'Litige', className: 'dispute' },
  },

  normalize(raw = {}, index = 0) {
    const ref = raw.reference || raw.ref || `#CMD-${1040 + index}`;
    const amount = Number(raw.amount ?? raw.gmv ?? (raw.gmv_cents != null ? raw.gmv_cents / 100 : 0)) || 0;
    const status = raw.status || 'pending';
    const product = raw.product || raw.listing?.title || raw.title || 'Commande industrielle';
    const supplier = typeof raw.supplier === 'object' ? raw.supplier : { company: raw.supplier || 'Fournisseur à confirmer' };
    const buyer = typeof raw.buyer === 'object' ? raw.buyer : { company: raw.buyer || (typeof DemoStore !== 'undefined' ? DemoStore.buyer.company : 'Acheteur') };
    const dueAt = raw.dueAt || raw.expected_delivery_date || raw.delivery_date || raw.date || null;
    const order = {
      ...raw,
      __raw: raw,
      reference: ref,
      ref,
      dossierRef: raw.dossierRef || raw.rfqReference || raw.workflowReference || null,
      workflowId: raw.workflowId || raw.caseId || null,
      role: raw.role || (raw.demoSupplierId ? 'supplier' : 'buyer'),
      buyer,
      supplier,
      product,
      lines: Array.isArray(raw.lines) && raw.lines.length ? raw.lines : [{
        product,
        quantity: Number(raw.quantity || 1),
        unit: raw.unit || 'unité',
        amount,
      }],
      quantity: Number(raw.quantity || raw.lines?.reduce?.((sum, line) => sum + Number(line.quantity || 0), 0) || 1),
      lots: Array.isArray(raw.lots) ? raw.lots : [],
      milestones: Array.isArray(raw.milestones) ? raw.milestones : [
        { key: 'validation', label: 'Validation commande', status: ['pending'].includes(status) ? 'current' : 'done', plannedAt: raw.date || null },
        { key: 'production', label: 'Production', status: ['accepted', 'confirmed', 'in_production', 'quality_control'].includes(status) ? 'current' : ['shipped', 'progress', 'delivered', 'done'].includes(status) ? 'done' : 'pending', plannedAt: dueAt },
        { key: 'shipping', label: 'Expédition / réception', status: ['shipped', 'progress'].includes(status) ? 'current' : ['delivered', 'done'].includes(status) ? 'done' : 'pending', plannedAt: dueAt },
        { key: 'closure', label: 'Clôture', status: ['delivered', 'done'].includes(status) ? 'done' : 'pending', plannedAt: raw.closedAt || null },
      ],
      plannedAt: raw.plannedAt || dueAt,
      actualAt: raw.actualAt || raw.deliveredAt || (['delivered', 'done'].includes(status) ? raw.date : null),
      risk: raw.risk || (status === 'disputed' ? 'high' : this.isLate({ ...raw, status, plannedAt: dueAt }) ? 'high' : 'low'),
      qualityEvidence: raw.qualityEvidence || raw.quality || { status: 'pending', documents: [] },
      shipping: raw.shipping || { status: ['shipped', 'progress'].includes(status) ? 'in_transit' : ['delivered', 'done'].includes(status) ? 'delivered' : 'pending', tracking: raw.tracking || null },
      invoice: raw.invoice || (raw.invoiceRef ? { reference: raw.invoiceRef, status: 'issued' } : null),
      lastEvent: raw.lastEvent || { label: this.statuses[status]?.label || status, at: raw.updatedAt || raw.date || null },
      amount,
      nextAction: raw.nextAction || this.defaultNextAction(status),
    };
    return order;
  },

  isLate(order) {
    return Boolean(order.plannedAt && !['delivered', 'done'].includes(order.status) && new Date(order.plannedAt) < new Date());
  },

  defaultNextAction(status) {
    return {
      pending: 'Valider la commande',
      accepted: 'Engager la production',
      confirmed: 'Engager la production',
      in_production: 'Déposer les preuves qualité',
      quality_control: 'Valider les preuves qualité',
      shipped: 'Confirmer la réception',
      progress: 'Confirmer la réception',
      delivered: 'Vérifier la facture',
      done: 'Aucune action',
      disputed: 'Suivre le litige',
    }[status] || 'Ouvrir la commande';
  },

  collection(rawOrders) {
    return (rawOrders || []).map((order, index) => this.normalize(order, index));
  },

  metrics(orders) {
    const list = this.collection(orders);
    return {
      total: list.length,
      inProgress: list.filter(order => !['delivered', 'done'].includes(order.status)).length,
      toValidate: list.filter(order => ['pending', 'quality_control'].includes(order.status)).length,
      risk: list.filter(order => order.risk === 'high' || this.isLate(order) || order.status === 'disputed').length,
      delivered: list.filter(order => ['delivered', 'done'].includes(order.status)).length,
      committed: list.reduce((sum, order) => sum + order.amount, 0),
    };
  },
};

const OrdersView = {
  _data: [],
  _filter: 'all',

  async render() {
    const root = document.getElementById('view-orders');
    if (!root) return;
    DemoStore.initialize();
    let orders;
    if (App.state.demoMode) {
      orders = App.isProviderRole()
        ? (DB.orders || []).filter(order => order.demoSupplierId === DemoStore.account(App.state.role).id)
        : DB.orders || [];
    } else {
      try {
        orders = await API.getOrders({ role: App.isProviderRole() ? 'supplier' : 'buyer', limit: 50 });
      } catch (err) {
        Utils.log('error', 'orders.load', { message: err?.message || String(err) });
        orders = [];
        Utils.toast('Les commandes ne sont pas disponibles pour le moment.', 'error');
      }
    }
    this._data = OrdersModel.collection(orders);
    const metrics = OrdersModel.metrics(this._data);
    const supplier = App.isProviderRole();
    const tabs = [
      ['all', 'Toutes'], ['todo', 'À traiter'], ['production', 'En production'],
      ['shipping', 'Expédition / réception'], ['closed', 'Clôturées'], ['disputed', 'Litiges'],
    ];
    root.innerHTML = `
      <div class="inner orders-view">
        <div class="workspace-context"><div><span class="label-mono">EXÉCUTION INDUSTRIELLE</span><strong>${supplier ? 'Commandes clients · engagement fournisseur' : 'Mes commandes · pilotage achats'}</strong><p>Jalons, preuves, expédition et documents financiers au même endroit.</p></div><span class="context-ref">${metrics.total} dossier${metrics.total > 1 ? 's' : ''}</span></div>
        <div class="page-header"><div class="page-header-left"><h1>${supplier ? 'Commandes clients' : 'Mes commandes'}</h1><p>${supplier ? 'Engagez, expédiez et facturez vos commandes.' : 'Suivez l’exécution de vos achats, de la validation à la réception.'}</p></div><button class="btn btn-ghost" data-route="messages">Messages contextualisés →</button></div>
        <div class="kpi-grid orders-kpis">
          ${this.kpi('En cours', metrics.inProgress, 'jalons ouverts', 'orange')}
          ${this.kpi('À valider', metrics.toValidate, 'action immédiate', 'teal')}
          ${this.kpi('En retard / risque', metrics.risk, 'surveillance requise', 'purple')}
          ${this.kpi('Livrées', metrics.delivered, `${Utils.fmtPrice(metrics.committed)} engagés`, 'green')}
        </div>
        <div class="tabs orders-tabs" role="tablist">${tabs.map(([key, label]) => `<button class="tab ${this._filter === key ? 'active' : ''}" role="tab" aria-selected="${this._filter === key}" data-order-filter="${key}">${label} <span class="tab-count">${this.countFilter(key)}</span></button>`).join('')}</div>
        <div class="panel document-panel orders-panel"><div class="table-wrap"><table id="orders-tbl"><thead><tr><th>Référence / dossier</th><th>Partenaire</th><th>Statut</th><th>Prochaine action</th><th>Échéance</th><th>Montant</th><th></th></tr></thead><tbody>${this.rows(this.filtered())}</tbody></table></div></div>
      </div>`;
  },

  kpi(label, value, note, color) {
    return `<div class="kpi-card kpi-${color}"><div class="kpi-label">${label}</div><div class="kpi-val">${value}</div><div class="kpi-delta neutral">${note}</div></div>`;
  },

  countFilter(filter) {
    return this.filterData(filter).length;
  },

  filterData(filter) {
    return this._data.filter(order => {
      if (filter === 'all') return true;
      if (filter === 'todo') return ['pending', 'quality_control'].includes(order.status) || order.risk === 'high';
      if (filter === 'production') return ['accepted', 'confirmed', 'in_production', 'quality_control'].includes(order.status);
      if (filter === 'shipping') return ['shipped', 'progress'].includes(order.status);
      if (filter === 'closed') return ['delivered', 'done'].includes(order.status);
      if (filter === 'disputed') return order.status === 'disputed' || order.risk === 'high' && order.dispute;
      return true;
    });
  },

  filtered() { return this.filterData(this._filter); },

  rows(data) {
    const supplier = App.isProviderRole();
    return data.length ? data.map(order => {
      const meta = OrdersModel.statuses[order.status] || { label: order.status, className: 'pending' };
      const partner = supplier ? order.buyer.company : order.supplier.company;
      const deadline = order.plannedAt ? new Date(order.plannedAt).toLocaleDateString('fr-FR') : 'À définir';
      const late = OrdersModel.isLate(order);
      return `<tr>
        <td><button class="order-ref-link" data-order-action="open" data-order-ref="${Utils.safeAttr(order.reference)}">${Utils.safeText(order.reference)}</button><small class="order-subref">${Utils.safeText(order.dossierRef || order.product)} · ${order.quantity} ${Utils.safeText(order.lines[0]?.unit || 'u.')}</small></td>
        <td>${Utils.safeText(partner)}</td>
        <td><span class="status-badge ${meta.className}">${Utils.safeText(meta.label)}</span>${order.risk === 'high' ? '<span class="order-risk">Risque</span>' : ''}</td>
        <td><span class="order-next-action">${Utils.safeText(order.nextAction)}</span></td>
        <td class="${late ? 'order-late' : ''}">${Utils.safeText(deadline)}${late ? '<small>En retard</small>' : ''}</td>
        <td class="order-amount">${Utils.fmtPrice(order.amount)}</td>
        <td><button class="btn btn-ghost btn-sm" data-order-action="open" data-order-ref="${Utils.safeAttr(order.reference)}">Détail</button></td>
      </tr>`;
    }).join('') : `<tr><td colspan="7"><div class="empty-state"><h3>Aucune commande dans cette vue</h3><p>Les commandes correspondant à ce filtre apparaîtront ici.</p></div></td></tr>`;
  },

  filter(filter, element) {
    this._filter = filter;
    document.querySelectorAll('#view-orders .tab').forEach(tab => {
      tab.classList.remove('active');
      tab.setAttribute('aria-selected', 'false');
    });
    element?.classList.add('active');
    element?.setAttribute('aria-selected', 'true');
    const body = document.querySelector('#orders-tbl tbody');
    if (body) body.innerHTML = this.rows(this.filtered());
  },

  find(ref) {
    const normalized = this._data.find(order => order.reference === ref || order.ref === ref);
    if (normalized) return normalized;
    const raw = (DB.orders || []).find(order => order.ref === ref || order.reference === ref);
    return raw ? OrdersModel.normalize(raw) : null;
  },

  open(ref) {
    const order = this.find(ref);
    if (!order) return Utils.toast('Commande introuvable.', 'error');
    const supplier = App.isProviderRole();
    const partner = supplier ? order.buyer.company : order.supplier.company;
    const events = (order.events || []).concat(order.lastEvent ? [order.lastEvent] : []).filter(Boolean);
    const actionButtons = this.actions(order);
    const workflowAvailable = Boolean(
      order.workflowId ||
      order.dossierRef ||
      order.reference === DemoStore.workflow?.order?.reference
    );
    Utils.openModal('modal-order', `<div class="modal order-modal">
      <div class="order-modal-head"><div><span class="label-mono">${Utils.safeText(order.dossierRef || 'COMMANDE')}</span><h3>${Utils.safeText(order.reference)}</h3><p>${Utils.safeText(order.product)} · ${Utils.safeText(partner)}</p></div><button class="btn btn-ghost btn-sm" data-order-action="close">Fermer</button></div>
      <div class="order-modal-grid"><div><span class="label-mono">MONTANT ENGAGÉ</span><strong>${Utils.fmtPrice(order.amount)}</strong></div><div><span class="label-mono">QUANTITÉ / LOTS</span><strong>${order.quantity} · ${(order.lots || []).length || '—'} lot(s)</strong></div><div><span class="label-mono">ÉCHÉANCE</span><strong>${Utils.safeText(order.plannedAt || 'À définir')}</strong></div><div><span class="label-mono">RISQUE</span><strong class="${order.risk === 'high' ? 'text-red' : 'text-green'}">${order.risk === 'high' ? 'À surveiller' : 'Maîtrisé'}</strong></div></div>
      <div class="order-modal-columns"><section><h4>Timeline des jalons</h4><div class="order-timeline">${order.milestones.map(milestone => `<div class="order-timeline-item ${milestone.status}"><span></span><div><strong>${Utils.safeText(milestone.label)}</strong><small>${Utils.safeText(milestone.plannedAt || 'Date à confirmer')} · ${milestone.status === 'done' ? 'Terminé' : milestone.status === 'current' ? 'En cours' : 'À venir'}</small></div></div>`).join('')}</div></section><section><h4>Documents & preuves</h4><div class="order-evidence">${(order.qualityEvidence.documents || []).map(doc => `<div><span class="badge badge-teal">PDF</span>${Utils.safeText(doc.name || doc)}</div>`).join('') || '<p class="muted">Aucune preuve déposée.</p>'}<p class="muted">${Utils.safeText(order.qualityEvidence.status || 'Contrôle qualité à planifier')}</p></div><h4>Derniers événements</h4><div class="order-events">${events.slice(0, 4).map(event => `<div><span>${Utils.safeText(event.at || '')}</span><strong>${Utils.safeText(event.label || '')}</strong><small>${Utils.safeText(event.detail || '')}</small></div>`).join('') || '<p class="muted">Aucun événement.</p>'}</div></section></div>
      <div class="order-links">${workflowAvailable
        ? `<button class="btn btn-ghost btn-sm" data-order-action="workflow" data-order-ref="${Utils.safeAttr(order.reference)}">Dossier workflow →</button>`
        : '<span class="document-ref">Aucun dossier workflow lié</span>'}
        <button class="btn btn-ghost btn-sm" data-order-action="messages" data-order-ref="${Utils.safeAttr(order.reference)}">Messages →</button>
        <button class="btn btn-ghost btn-sm" data-order-action="invoice" data-order-ref="${Utils.safeAttr(order.reference)}">Facture →</button>
      </div>
      <div class="modal-actions">${actionButtons}</div>
    </div>`);
  },

  openWorkflow(ref) {
    const order = this.find(ref);
    if (!order) return Utils.toast('Commande introuvable.', 'error');
    if (order.workflowId || order.dossierRef) {
      Utils.closeModal('modal-order');
      Router.navigate('workflow', { caseId: order.workflowId || order.dossierRef });
      return;
    }
    const workflowReference = order.dossierRef || order.workflowId;
    const workflow = DemoStore.workflow;
    if (!workflow || (workflowReference && workflow.reference !== workflowReference && workflow.id !== workflowReference)) {
      return Utils.toast(`Aucun dossier workflow lié à ${order.reference}.`, 'info');
    }
    Utils.closeModal('modal-order');
    Router.navigate('workflow', { caseId: order.workflowId || order.dossierRef });
  },

  openMessages(ref) {
    const order = this.find(ref);
    if (!order) return Utils.toast('Commande introuvable.', 'error');
    const conversation = (DB.conversations || []).find(item =>
      item.subject === `Commande ${order.reference}` ||
      item.subject === `Commande ${order.ref}` ||
      item.subject.includes(order.reference)
    );
    if (typeof MessagesView !== 'undefined') MessagesView.selectedId = conversation?.id || null;
    Utils.closeModal('modal-order');
    Router.navigate('messages');
  },

  openInvoice(ref) {
    const order = this.find(ref);
    if (!order) return Utils.toast('Commande introuvable.', 'error');
    const invoice = (DB.invoices || []).find(item =>
      item.orderRef === order.reference ||
      item.orderRef === order.ref ||
      item.order_id === order.id
    );
    if (!invoice && App.isProviderRole() && ['shipped', 'delivered', 'done'].includes(order.status)) {
      return this.act(ref, 'invoice');
    }
    Utils.closeModal('modal-order');
    Router.navigate('invoices');
    if (invoice && typeof InvoicesView !== 'undefined') setTimeout(() => InvoicesView.open(invoice.id), 0);
  },

  actions(order) {
    const supplier = App.isProviderRole();
    const buttons = [];
    if (supplier) {
      if (order.status === 'pending') buttons.push(`<button class="btn btn-teal" data-order-action="accept" data-order-ref="${Utils.safeAttr(order.reference)}">Engager la commande</button>`);
      if (['accepted', 'confirmed'].includes(order.status)) {
        buttons.push(order.workflowId || order.dossierRef
          ? `<button class="btn btn-teal" data-order-action="workflow" data-order-ref="${Utils.safeAttr(order.reference)}">Ouvrir le workflow</button>`
          : `<button class="btn btn-teal" data-order-action="ship" data-order-ref="${Utils.safeAttr(order.reference)}">Marquer expédiée</button>`);
      }
      if (['shipped', 'delivered', 'done'].includes(order.status) && !order.invoice) buttons.push(`<button class="btn btn-primary" data-order-action="invoice" data-order-ref="${Utils.safeAttr(order.reference)}">Émettre la facture</button>`);
    } else {
      if (order.status === 'pending') buttons.push(`<button class="btn btn-primary" data-order-action="accept" data-order-ref="${Utils.safeAttr(order.reference)}">Accepter la commande</button>`);
      if (['shipped', 'progress'].includes(order.status)) buttons.push(`<button class="btn btn-green" data-order-action="receive" data-order-ref="${Utils.safeAttr(order.reference)}">Confirmer la réception</button><button class="btn btn-danger" data-order-action="dispute" data-order-ref="${Utils.safeAttr(order.reference)}">Ouvrir un litige</button>`);
    }
    return buttons.length ? buttons.join('') : '<span class="muted">Aucune action disponible pour ce rôle ou cet état.</span>';
  },

  async act(ref, action) {
    const order = this.find(ref);
    if (!order) return Utils.toast('Commande introuvable.', 'error');
    const liveSession = typeof SupabaseConfig !== 'undefined'
      && SupabaseConfig.isConfigured()
      && typeof Auth !== 'undefined'
      && await Auth.getSession();
    const liveStatus = { accept: 'accepted', ship: 'shipped', receive: 'delivered', dispute: 'disputed' }[action];
    if (liveSession && action === 'invoice' && order.id) {
      try {
        const invoice = await API.createInvoiceFromOrder(order);
        DB.invoices = [invoice, ...(DB.invoices || [])];
        order.invoice = { reference: invoice.number || invoice.id, status: invoice.status };
        if (order.__raw) order.__raw.invoice = order.invoice;
        Utils.closeModal('modal-order');
        Utils.toast('Facture émise.');
        Router.navigate('invoices');
        return;
      } catch (error) {
        Utils.log('error', 'orders.create_invoice', { message: error?.message || String(error), orderId: order.id });
        Utils.toast('La facture n’a pas pu être émise.', 'error');
        return;
      }
    }
    if (liveSession && liveStatus && order.id) {
      try {
        await API.updateOrderStatus(order.id, liveStatus);
        Utils.closeModal('modal-order');
        await this.render();
        Utils.toast('Commande mise à jour.');
        return;
      } catch (error) {
        Utils.log('error', 'orders.update_status', { message: error?.message || String(error), orderId: order.id });
        Utils.toast('La commande n’a pas pu être mise à jour.', 'error');
        return;
      }
    }
    if (liveSession && (liveStatus || action === 'invoice') && !order.id) {
      Utils.log('error', 'orders.missing_remote_id', { action, reference: order.reference });
      Utils.toast('Cette commande distante ne possède pas d’identifiant exploitable.', 'error');
      return;
    }
    let result;
    if (action === 'invoice') result = DemoStore.createInvoice(order);
    else if (action === 'receive') result = DemoStore.updateOrder(order, 'delivered');
    else if (action === 'dispute') result = DemoStore.updateOrder(order, 'disputed');
    else if (action === 'accept') result = DemoStore.updateOrder(order, App.isProviderRole() ? 'accepted' : 'accepted');
    else if (action === 'ship') result = DemoStore.updateOrder(order, 'shipped');
    if (result === false) return;
    Utils.closeModal('modal-order');
    App.buildShell();
    if (action === 'invoice') Router.navigate('invoices');
    else this.render();
  },
};
