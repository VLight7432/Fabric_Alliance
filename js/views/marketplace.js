const MarketplaceView = {
  filterCat: 'all',
  currentId: null,
  listings: [],
  isFallbackDemo: false,

  async render(params = {}) {
    document.getElementById('view-marketplace').innerHTML = `
      <div class="inner">
        <div class="page-header">
          <div class="page-header-left">
            <h1>Marketplace</h1>
            <p id="mkt-count">Chargement des produits…</p>
          </div>
        </div>
        <div class="market-bar">
          <div class="search-wrap">
            <span class="search-icon">⌕</span>
            <input type="text" id="mkt-search" data-market-search placeholder="Produit, fournisseur…">
          </div>
          <div class="market-categories" role="group" aria-label="Filtrer par catégorie">
            <button type="button" class="chip active" aria-pressed="true" data-market-action="category:all">Tout</button>
            <button type="button" class="chip" aria-pressed="false" data-market-action="category:meca">Mécanique</button>
            <button type="button" class="chip" aria-pressed="false" data-market-action="category:elec">Électrique</button>
            <button type="button" class="chip" aria-pressed="false" data-market-action="category:metal">Métallurgie</button>
            <button type="button" class="chip" aria-pressed="false" data-market-action="category:hydraulique">Hydraulique</button>
            <button type="button" class="chip" aria-pressed="false" data-market-action="category:fixation">Fixation</button>
          </div>
        </div>
        <div class="listings-grid" id="mkt-grid"></div>
      </div>`;

    // Mode live (Supabase) avec fallback démo
    this.isFallbackDemo = false;
    if (App.state.demoMode) {
      this.useDemoListings(params);
      return;
    }

    try {
      this.listings = await API.getListings();
      if (this.listings.length === 0) {
        this.useDemoListings(params);
        return;
      }
      const countEl = document.getElementById('mkt-count');
      if (countEl) countEl.textContent = `${this.listings.length} produits industriels disponibles`;
      this.renderListings(this.listings);
      if (params.detail) this.showDetail(params.detail);
    } catch (err) {
      Utils.log('error', 'marketplace.load', { message: err?.message || String(err) });
      this.listings = [];
      this.isFallbackDemo = false;
      const countEl = document.getElementById('mkt-count');
      if (countEl) countEl.textContent = 'Catalogue indisponible';
      this.renderListings([]);
      Utils.toast('Le catalogue n’est pas disponible pour le moment.', 'error');
    }
  },

  useDemoListings(params = {}) {
    this.isFallbackDemo = true;
    this.listings = (DB?.listings || []).map(l => ({
      ...l,
      category: l.cat,
      company: l.supplier,
      supplier_location: l.location,
      price_cents: Math.round((l.price || 0) * 100),
      price_unit: l.unit,
      supplier_rating: l.rating,
      supplier_reviews: l.reviews,
      certified: !!l.certified,
      is_pro: !!l.pro,
      description: l.desc,
      specs: l.specs,
    }));
    const countEl = document.getElementById('mkt-count');
    if (countEl) countEl.textContent = `${this.listings.length} produits industriels disponibles (démo)`;
    this.renderListings(this.listings);
    Utils.toast('Données de démonstration affichées');
    if (params.detail) this.showDetail(params.detail);
  },

  setCat(cat, el) {
    this.filterCat = cat;
    document.querySelectorAll('#view-marketplace .chip').forEach(c => {
      c.classList.remove('active');
      c.setAttribute('aria-pressed', 'false');
    });
    el.classList.add('active');
    el.setAttribute('aria-pressed', 'true');
    this.filter();
  },

  filter() {
    const q = (document.getElementById('mkt-search')?.value || '').toLowerCase();
    let data = [...this.listings];

    if (this.filterCat !== 'all') {
      const categoryAliases = {
        meca: ['meca', 'mécanique'],
        elec: ['elec', 'électrique', 'électrotechnique', 'instrumentation'],
        metal: ['metal', 'métallurgie'],
        hydraulique: ['hydraulique'],
        fixation: ['fixation'],
      };
      const aliases = categoryAliases[this.filterCat] || [this.filterCat];
      data = data.filter(l => aliases.some(alias => (l.category || '').toLowerCase().includes(alias)));
    }
    if (q) {
      data = data.filter(l =>
        (l.title || '').toLowerCase().includes(q) ||
        (l.company || '').toLowerCase().includes(q)
      );
    }

    this.renderListings(data);
  },

  renderListings(data) {
    const g = document.getElementById('mkt-grid');
    if (!g) return;
    if (!data || data.length === 0) {
      g.innerHTML = `<p class="market-empty">Aucun produit ne correspond à votre recherche.</p>`;
      return;
    }

    g.innerHTML = data.map(l => {
      const price = (l.price_cents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
      const supplierName = Utils.safeText(l.company || `${l.first_name || ''} ${l.last_name || ''}`.trim());
      const loc = Utils.safeText(l.supplier_location || '');
      const badge = l.certified ? '<span class="badge badge-green">✓ CERTIFIÉ</span>' : (l.is_pro ? '<span class="badge badge-orange">PRO</span>' : '');
      return `
      <div class="listing-card" data-market-action="detail:${Utils.safeAttr(l.id)}">
        <div class="listing-img">${Utils.safeText(l.emoji || 'PR')}<div class="listing-img-badge">${badge}</div></div>
        <div class="listing-body">
          <div class="listing-cat">${Utils.safeText(l.category || 'Produit industriel')}</div>
          <div class="listing-title">${Utils.safeText(l.title)}</div>
          <div class="listing-supplier">${supplierName}${loc ? ' · ' + loc : ''}</div>
          <div class="listing-footer">
            <div class="listing-price">${price} <span>/ ${Utils.safeText(l.price_unit)}</span></div>
            <div class="rating-row"><span class="stars">★</span>${l.supplier_rating?.toFixed?.(1) || '5,0'} <span class="marketplace-muted">(${l.supplier_reviews || 0})</span></div>
          </div>
          <div class="listing-qualifications">
            ${Utils.qualificationBadges(l).slice(0, 2).map(b => `<span class="badge badge-teal">${Utils.safeText(b)}</span>`).join('')}
          </div>
        </div>
      </div>`;
    }).join('');
  },

  async showDetail(id) {
    this.currentId = id;
    App.state.qty = 1;
    const l = this.listings.find(x => String(x.id) === String(id));
    if (!l) {
      Utils.log('error', 'marketplace.open_listing', { message: 'Produit introuvable', listingId: id });
      Utils.toast('Impossible de charger ce produit (démo).');
      return;
    }

    App.state.currentListing = l;
    if (String(Router.currentParams?.detail || '') !== String(id)) {
      Router.syncLocation('marketplace', { detail: id });
    }
    const priceUnit = (l.price_cents / 100);
    const priceLabel = priceUnit.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
    const supplierName = Utils.safeText(l.company || `${l.first_name || ''} ${l.last_name || ''}`.trim());
    const loc = Utils.safeText(l.supplier_location || '');

    document.getElementById('view-detail').innerHTML = `
      <div class="inner">
        <div class="back-btn" data-route="marketplace">← Retour marketplace</div>
        <div class="detail-layout">
          <div>
            <div class="detail-img">${Utils.safeText(l.emoji || 'PR')}</div>
            <div class="detail-cat">${Utils.safeText(l.catLabel || l.category || 'Produit industriel')} ${l.certified?'<span class="badge badge-teal">✓ Certifié</span>':''}</div>
            <h1 class="detail-title">${Utils.safeText(l.title)}</h1>
            <div class="marketplace-supplier-meta">
              <span class="marketplace-supplier-name"><strong>${supplierName}</strong>${loc ? ' · ' + loc : ''}</span>
              <span class="rating-row"><span class="stars">★</span>${l.supplier_rating?.toFixed?.(1) || '5,0'} <span class="marketplace-muted">(${l.supplier_reviews || 0})</span></span>
            </div>
            <p class="detail-desc">${Utils.safeText(l.description || '')}</p>
          </div>
          <div>
            <div class="buy-panel">
              <div class="label-mono marketplace-buy-label">PRIX UNITAIRE</div>
              <div class="buy-price">${priceLabel} <span>/ ${Utils.safeText(l.price_unit)}</span></div>
              <div class="marketplace-buy-lead">Délai : ${Utils.safeText(l.lead_time || 'À définir avec le fournisseur')}</div>
              <div class="qty-row">
                <span class="label-mono">Quantité</span>
                <div class="qty-ctrl">
                  <div class="qty-btn" data-market-action="qty:-1">−</div>
                  <input class="qty-num" id="qty-inp" value="1" data-market-quantity>
                  <div class="qty-btn" data-market-action="qty:1">+</div>
                </div>
              </div>
              <div class="info-box orange marketplace-commission-box" id="commission-box">
                <div class="commission-row"><span>Sous-total</span><span id="sub-tot" class="marketplace-commission-value">${Utils.fmtPrice(priceUnit)}</span></div>
                <div class="commission-row"><span>Commission (17%)</span><span id="com-amt" class="marketplace-commission-value muted">−${(priceUnit*.17).toFixed(2)}€</span></div>
                <div class="commission-row total"><span>Total</span><span id="tot-ttc" class="marketplace-commission-value total">${Utils.fmtPrice(priceUnit)}</span></div>
              </div>
              <button class="btn btn-primary btn-full btn-lg" data-market-action="order">Commander →</button>
              <button class="btn btn-ghost btn-full marketplace-quote-button" data-market-action="quote">Demander un devis / conditions</button>
              <div class="trust-badges">
                ${this.isFallbackDemo ? `<div class="trust-item">Mode fallback — données locales</div>` : `<div class="trust-item">Paiement Stripe (mode test)</div>`}
                <div class="trust-item"><span class="trust-icon">✓</span>Commission 17% transparente</div>
              </div>
            </div>
          </div>
        </div>
      </div>`;

    Router.showView('detail');
    this.updatePrices();
  
  },

  chgQty(d) { App.state.qty = Math.max(1, App.state.qty+d); this.updatePrices(); },
  setQty(v) { App.state.qty = Math.max(1, parseInt(v)||1); this.updatePrices(); },
  updatePrices() {
    const l = App.state.currentListing; if(!l) return;
    const priceUnit = (l.price_cents / 100);
    const tot = priceUnit * App.state.qty;
    document.getElementById('qty-inp').value = App.state.qty;
    document.getElementById('sub-tot').textContent = Utils.fmtPrice(tot);
    document.getElementById('com-amt').textContent = '−'+(tot*.17).toFixed(2)+'€';
    document.getElementById('tot-ttc').textContent = Utils.fmtPrice(tot);
  },

  openOrder() {
    const l = App.state.currentListing;
    const priceUnit = (l.price_cents / 100);
    const tot = priceUnit * App.state.qty;
    Utils.openModal('modal-order', `<div class="modal">
      <h3>Confirmer la commande</h3>
      <p>Paiement sécurisé via Stripe. La commission Fabric'alliance (17%) est prélevée automatiquement, le solde est versé au fournisseur via Stripe Connect.</p>
      <div class="marketplace-order-summary">
        <div class="marketplace-order-row"><span class="marketplace-order-label">Produit</span><span><strong>${Utils.safeText(l.title)}</strong></span></div>
        <div class="marketplace-order-row"><span class="marketplace-order-label">Quantité</span><span class="marketplace-order-mono">${App.state.qty} ${l.price_unit}</span></div>
        <div class="marketplace-order-row"><span class="marketplace-order-label">Commission (17%)</span><span class="marketplace-order-mono marketplace-order-muted">−${(tot*.17).toFixed(2)}€</span></div>
        <div class="marketplace-order-row marketplace-order-total"><span>Total à payer</span><span class="marketplace-order-total-value">${Utils.fmtPrice(tot)}</span></div>
      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost" data-market-action="close">Annuler</button>
        <button class="btn btn-primary" data-market-action="confirm">Confirmer & Payer →</button>
      </div>
    </div>`);
  },

  openQuoteRequest() {
    const listing = App.state.currentListing;
    if (!listing) return;
    Utils.openModal('modal-order', `
      <div class="modal">
        <h3>Demander un devis</h3>
        <p>Pour les achats industriels, formalisez la quantité, l’échéance et les contraintes avant de commander.</p>
        <div class="form-group"><label>Quantité</label><input class="form-control" id="rfq-quantity" type="number" min="1" value="${App.state.qty || 1}"></div>
        <div class="form-group"><label>Date de livraison souhaitée</label><input class="form-control" id="rfq-delivery-date" type="date"></div>
        <div class="form-group"><label>Contraintes / documents</label><textarea class="form-control textarea" id="rfq-requirements" placeholder="Tolérances, conditionnement, certificat matière, incoterm…"></textarea></div>
        <div class="modal-actions">
          <button class="btn btn-ghost" data-market-action="close">Annuler</button>
          <button class="btn btn-primary" data-market-action="submit-quote">Envoyer la RFQ</button>
        </div>
      </div>
    `);
  },

  async submitQuoteRequest() {
    const listing = App.state.currentListing;
    if (!listing) return;
    const quantity = parseInt(document.getElementById('rfq-quantity')?.value || '0', 10);
    const deliveryDate = document.getElementById('rfq-delivery-date')?.value;
    const requirements = document.getElementById('rfq-requirements')?.value?.trim();
    if (!quantity || quantity < 1 || !requirements) {
      Utils.toast('Quantité et contraintes métier requises', 'error');
      return;
    }
    const message = [
      `Demande de devis pour ${listing.title || 'cette annonce'}`,
      `Quantité : ${quantity}`,
      deliveryDate ? `Date de livraison souhaitée : ${deliveryDate}` : null,
      `Contraintes / documents : ${requirements}`,
    ].filter(Boolean).join('\n');
    try {
      const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
      const supplierId = listing.supplier_id || listing.supplierId || listing.supplier?.id;
      if (session && typeof SupabaseConfig !== 'undefined' && SupabaseConfig.isConfigured() && typeof API !== 'undefined') {
        if (!supplierId) throw new Error('Fournisseur distant introuvable pour cette annonce.');
        const conversationId = await API.getOrCreateConversation(supplierId, 'listing', listing.id);
        const result = await API.sendMessage(conversationId, message);
        if (result?.conversationMetadataUpdated === false) {
          Utils.toast('RFQ envoyée, mais le résumé de la conversation n’a pas pu être actualisé.', 'error');
        } else {
          Utils.toast('RFQ envoyée au fournisseur.');
        }
        Utils.closeModal('modal-order');
        if (typeof MessagesView !== 'undefined') MessagesView.selectedId = conversationId;
        Router.navigate('messages');
      } else {
        DemoStore.requestProductQuote(listing, { quantity, deliveryDate, requirements });
        App.buildSidebar();
        Utils.closeModal('modal-order');
      }
    } catch (error) {
      Utils.log('error', 'marketplace.submit_quote', { message: error?.message || String(error), listingId: listing.id });
      Utils.toast('La RFQ n’a pas pu être envoyée.', 'error');
    }
  },

  async confirmAndPay() {
    const listing = App.state.currentListing;
    const qty = App.state.qty || 1;

    if (!listing?.id) {
      Utils.toast('Produit introuvable');
      return;
    }

    if (App.state.demoMode || this.isFallbackDemo) {
      this.showDemoPayment(listing, qty);
      return;
    }

    if (!StripeAPI.init()) {
      Utils.toast("Le paiement Stripe n'est pas configuré.", 'error');
      return;
    }

    const deliveryAddress = {
      label: 'Adresse de livraison',
      country: 'FR',
    };

    try {
      const { order, clientSecret } = await API.createOrder({
        listingId: listing.id,
        quantity: qty,
        deliveryAddress,
      });

      Utils.closeModal('modal-order');
      StripeAPI.showPaymentModal({
        order: { ...order, listing },
        clientSecret,
        onSuccess: () => Router.navigate('orders'),
      });
    } catch (err) {
      Utils.log('error', 'marketplace.create_payment', { message: err?.message || String(err), listingId: listing.id });
      Utils.toast(`Paiement indisponible : ${err.message || 'veuillez réessayer'}`, 'error');
    }
  },

  showDemoPayment(listing, qty) {
    const unit = (listing.price_cents || 0) / 100;
    const total = unit * qty;
    Utils.openModal('modal-order', `<div class="modal marketplace-demo-modal">
      <h3>Paiement de démonstration</h3>
      <p class="marketplace-demo-note">Aucun paiement réel ne sera effectué.</p>
      <div class="marketplace-demo-summary">
        <div class="marketplace-order-row"><span>Produit</span><strong>${Utils.safeText(listing.title)}</strong></div>
        <div class="marketplace-order-row"><span>Quantité</span><span>${qty} ${Utils.safeText(listing.price_unit)}</span></div>
        <div class="marketplace-order-row marketplace-order-total"><span>Total TTC</span><span class="marketplace-order-total-value">${Utils.fmtPrice(total)}</span></div>
      </div>
      <div class="form-group">
        <label>Carte de test</label>
        <input class="form-control" value="4242 4242 4242 4242" readonly>
      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost" data-market-action="close">Annuler</button>
        <button class="btn btn-primary" id="demo-payment-btn" data-market-action="payment">Payer ${Utils.fmtPrice(total)} →</button>
      </div>
    </div>`);
  },

  completeDemoPayment() {
    const listing = App.state.currentListing;
    const qty = App.state.qty || 1;
    if (!listing?.id) {
      Utils.toast('Produit introuvable', 'error');
      return;
    }

    const button = document.getElementById('demo-payment-btn');
    if (button) {
      button.disabled = true;
      button.textContent = 'Paiement confirmé';
    }

    const unit = (listing.price_cents || 0) / 100;
    const gmv = unit * qty;
    const existingRefs = (DB.orders || [])
      .map(order => Number.parseInt(String(order.ref || '').replace('#CMD-', ''), 10))
      .filter(Number.isFinite);
    const ref = `#CMD-${Math.max(1000, ...existingRefs) + 1}`;

    DB.orders = DB.orders || [];
    DB.orders.unshift({
      ref,
      product: listing.title,
      supplier: listing.company || listing.supplier || 'Fournisseur',
      gmv: Math.round(gmv * 100) / 100,
      net: Math.round(gmv * 0.83 * 100) / 100,
      date: new Date().toISOString().slice(0, 10),
      status: 'accepted',
      isDemo: true,
      demoSupplierId: DemoStore.supplier.id,
    });

    Utils.closeModal('modal-order');
    App.buildSidebar();
    Utils.toast(`Paiement confirmé — commande ${ref}`);
    Router.navigate('orders');
  },
};



// NOTE: Les autres vues (Orders/Listings/Messages/PostForms) sont dans leurs fichiers dédiés.
