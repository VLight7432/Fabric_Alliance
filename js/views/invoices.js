const InvoicesView = {
  realtimeUserId: null,

  visibleDemoInvoices() {
    const role = App.state.role;
    if (role === 'expert') return [];
    const account = DemoStore.account(role);
    return (DB.invoices || []).filter(invoice =>
      role === 'buyer'
        ? invoice.buyer === account.company
        : invoice.supplier === account.company
    );
  },

  normalize(raw = {}, index = 0) {
    const amount = Number(raw.amount ?? (raw.amount_cents != null ? raw.amount_cents / 100 : 0)) || 0;
    const netAmount = Number(raw.netAmount ?? (raw.net_amount_cents != null ? raw.net_amount_cents / 100 : amount)) || 0;
    const vatAmount = Number(raw.vatAmount ?? (raw.vat_amount_cents != null ? raw.vat_amount_cents / 100 : amount - netAmount)) || 0;
    return {
      ...raw,
      id: raw.id || raw.number || `FAC-${String(index + 1).padStart(4, '0')}`,
      number: raw.number || raw.id,
      orderId: raw.orderId || raw.order_id || raw.order?.id || null,
      workflowId: raw.workflowId || raw.workflow_id || raw.order?.workflow_id || null,
      orderRef: raw.orderRef || raw.order?.reference || raw.order_reference || '—',
      supplier: raw.supplier?.company || raw.supplier || 'Fournisseur à confirmer',
      buyer: raw.buyer?.company || raw.buyer || 'Acheteur à confirmer',
      amount,
      netAmount,
      vatRate: Number(raw.vatRate ?? raw.vat_rate ?? 20),
      vatAmount,
      paymentTerms: raw.paymentTerms || raw.payment_terms || 'Paiement sécurisé à la réception',
      issuedAt: raw.issuedAt || raw.issued_at || null,
      dueAt: raw.dueAt || raw.due_at || null,
      paidAt: raw.paidAt || raw.paid_at || null,
      status: raw.status || 'issued',
    };
  },

  workflowIdFor(invoice) {
    if (invoice.workflowId) return invoice.workflowId;
    const order = (DB.orders || []).find(item =>
      (invoice.orderId && String(item.id) === String(invoice.orderId))
      || item.reference === invoice.orderRef
      || item.ref === invoice.orderRef
    );
    return order?.workflowId || order?.caseId || order?.dossierRef
      || (App.state.demoMode && DemoStore.workflow?.order?.reference === invoice.orderRef ? DemoStore.workflow.id : null);
  },

  async render() {
    DemoStore.initialize();
    let invoices;
    if (App.state.demoMode) {
      invoices = this.visibleDemoInvoices().map((invoice, index) => this.normalize(invoice, index));
    } else {
      try {
        const session = typeof SupabaseConfig !== 'undefined'
          && SupabaseConfig.isConfigured()
          && typeof Auth !== 'undefined'
          && await Auth.getSession();
        if (!session) throw new Error('Session absente');
        invoices = (await API.getInvoices({ limit: 50 })).map((invoice, index) => this.normalize(invoice, index));
        DB.invoices = invoices;
        const userId = session.user?.id || session.id;
        if (userId && this.realtimeUserId !== userId && typeof Realtime !== 'undefined') {
          if (this.realtimeUserId) Realtime.unsubscribe(`invoices_${this.realtimeUserId}`);
          this.realtimeUserId = userId;
          Realtime.subscribeToInvoices(userId, (payload) => {
            const next = this.normalize(payload.new || {});
            const index = DB.invoices.findIndex(item => String(item.id) === String(next.id));
            if (payload.eventType === 'DELETE') {
              DB.invoices = DB.invoices.filter(item => String(item.id) !== String(payload.old?.id));
            } else if (index >= 0) {
              DB.invoices[index] = { ...DB.invoices[index], ...next };
            } else {
              DB.invoices.unshift(next);
            }
            this.render();
          });
        }
      } catch (err) {
        Utils.log('error', 'invoices.load', { message: err?.message || String(err) });
        invoices = [];
        Utils.toast('Les factures ne sont pas disponibles pour le moment.', 'error');
      }
    }
    document.getElementById('view-invoices').innerHTML = `
      <div class="inner">
        <div class="page-header"><div class="page-header-left"><h1>Factures</h1><p>${App.isProviderRole() ? 'Factures émises à vos clients.' : 'Factures associées à vos commandes.'}</p></div></div>
        <div class="panel document-panel invoices-panel"><div class="table-wrap"><table>
          <tr><th>Facture</th><th>Commande</th><th>${App.isProviderRole() ? 'Client' : 'Fournisseur'}</th><th>Total TTC</th><th>Émise / échéance</th><th>Statut</th><th></th></tr>
          ${invoices.length ? invoices.map(invoice => `<tr>
            <td class="invoice-number">${Utils.safeText(invoice.number || invoice.id)}</td>
            <td>${invoice.orderRef}</td>
            <td>${App.isProviderRole() ? invoice.buyer : invoice.supplier}</td>
            <td class="invoice-amount">${Utils.fmtPrice(invoice.amount)}</td>
            <td>${invoice.issuedAt ? new Date(invoice.issuedAt).toLocaleDateString('fr-FR') : '—'} · ${invoice.dueAt ? new Date(invoice.dueAt).toLocaleDateString('fr-FR') : '—'}</td>
            <td><span class="status-badge ${invoice.status === 'paid' ? 'done' : 'progress'}">${invoice.status === 'paid' ? 'Payée' : 'À régler'}</span></td>
            <td><button class="btn btn-ghost btn-sm" data-invoice-action="print" data-invoice-id="${Utils.safeAttr(invoice.id)}">Imprimer</button>${this.workflowIdFor(invoice) ? `<button class="btn btn-ghost btn-sm invoice-workflow-link" data-route="workflow" data-case-id="${Utils.safeAttr(this.workflowIdFor(invoice))}">Dossier</button>` : ''}</td>
          </tr>`).join('') : `<tr><td colspan="7" class="invoice-empty">Aucune facture. Le fournisseur peut en émettre après l’expédition d’une commande.</td></tr>`}
        </table></div></div>
      </div>`;
  },

  open(id) {
    const source = App.state.demoMode ? this.visibleDemoInvoices() : (DB.invoices || []);
    const invoice = source.map(item => this.normalize(item)).find(item => String(item.id) === String(id));
    if (!invoice) return Utils.toast('Facture introuvable.', 'error');
    Utils.openModal('modal-contact', `<div class="modal">
      <div class="order-modal-head"><div><span class="label-mono">DOCUMENT FINANCIER</span><h3>${Utils.safeText(invoice.id)}</h3><p>Commande ${Utils.safeText(invoice.orderRef)}</p></div><button class="btn btn-ghost btn-sm" data-invoice-action="close" data-modal="modal-contact">Fermer</button></div>
      <div class="order-modal-grid">
        <div><span class="label-mono">FOURNISSEUR</span><strong>${Utils.safeText(invoice.supplier)}</strong></div>
        <div><span class="label-mono">CLIENT</span><strong>${Utils.safeText(invoice.buyer)}</strong></div>
        <div><span class="label-mono">TOTAL TTC</span><strong>${Utils.fmtPrice(invoice.amount)}</strong></div>
        <div><span class="label-mono">ÉCHÉANCE</span><strong>${Utils.safeText(invoice.dueAt || '—')}</strong></div>
      </div>
      <div class="info-box teal invoice-status-box"><strong>${invoice.status === 'paid' ? 'Facture réglée' : 'Facture à régler'}</strong><br>Émise le ${Utils.safeText(invoice.issuedAt || '—')} · Conditions : ${Utils.safeText(invoice.paymentTerms || '—')}</div>
      <div class="modal-actions"><button class="btn btn-primary" data-invoice-action="print" data-invoice-id="${Utils.safeAttr(invoice.id)}">Imprimer</button></div>
    </div>`);
  },

  print(id) {
    const source = App.state.demoMode ? this.visibleDemoInvoices() : (DB.invoices || []);
    const invoice = source.map(item => this.normalize(item)).find(item => String(item.id) === String(id));
    if (!invoice) return;
    const content = `<h1>Fabric'alliance</h1><h2>Facture ${invoice.id}</h2><p>Commande : ${invoice.orderRef}</p><p>Fournisseur : ${invoice.supplier}</p><p>Client : ${invoice.buyer}</p><p>Total HT : ${Utils.fmtPrice(invoice.netAmount ?? invoice.amount)}</p><p>TVA : ${invoice.vatRate ?? 20}%</p><p>Total TTC : ${Utils.fmtPrice(invoice.amount)}</p><p>Échéance : ${invoice.dueAt || '—'}</p><p>Conditions : ${invoice.paymentTerms || '—'}</p><p>Statut : ${invoice.status === 'paid' ? 'Payée' : 'À régler'}</p>`;
    const windowRef = window.open('', '_blank');
    if (!windowRef) {
      Utils.toast('Autorisez les fenêtres contextuelles pour imprimer la facture.', 'error');
      return;
    }
    windowRef.document.write(content);
    windowRef.document.close();
    windowRef.print();
  },
};
