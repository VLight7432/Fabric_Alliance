const MarketplaceView = {
  filterCat: 'all',
  currentId: null,
  listings: [],
  isFallbackDemo: false,

  async render() {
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
            <span class="search-icon">🔍</span>
            <input type="text" id="mkt-search" placeholder="Produit, fournisseur…" oninput="MarketplaceView.filter()">
          </div>
          <div style="display:flex;gap:7px;flex-wrap:wrap">
            <div class="chip active" onclick="MarketplaceView.setCat('all',this)">Tout</div>
            <div class="chip" onclick="MarketplaceView.setCat('meca',this)">Mécanique</div>
            <div class="chip" onclick="MarketplaceView.setCat('elec',this)">Électrique</div>
            <div class="chip" onclick="MarketplaceView.setCat('metal',this)">Métallurgie</div>
            <div class="chip" onclick="MarketplaceView.setCat('hydraulique',this)">Hydraulique</div>
            <div class="chip" onclick="MarketplaceView.setCat('fixation',this)">Fixation</div>
          </div>
        </div>
        <div class="listings-grid" id="mkt-grid"></div>
      </div>`;

    // Mode live (Supabase) avec fallback démo
    this.isFallbackDemo = false;
    try {
      this.listings = await API.getListings();
      const countEl = document.getElementById('mkt-count');
      if (countEl) countEl.textContent = `${this.listings.length} produits industriels disponibles`;
      this.renderListings(this.listings);
    } catch (err) {
      console.error('Marketplace live indisponible, fallback démo', err);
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
      if (countEl) countEl.textContent = `${this.listings.length} produits industriels disponibles (fallback démo)`;
      this.renderListings(this.listings);
      Utils.toast('⚠️ Mode fallback : données démo');
    }
  },

  setCat(cat, el) {
    this.filterCat = cat;
    document.querySelectorAll('#view-marketplace .chip').forEach(c => c.classList.remove('active'));
    el.classList.add('active');
    this.filter();
  },

  filter() {
    const q = (document.getElementById('mkt-search')?.value || '').toLowerCase();
    let data = [...this.listings];

    if (this.filterCat !== 'all') {
      data = data.filter(l => (l.category || '').toLowerCase().includes(this.filterCat));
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
      g.innerHTML = `<p style="color:var(--text2);font-size:13px">Aucun produit ne correspond à votre recherche.</p>`;
      return;
    }

    g.innerHTML = data.map(l => {
      const price = (l.price_cents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
      const supplierName = l.company || `${l.first_name || ''} ${l.last_name || ''}`.trim();
      const loc = l.supplier_location || '';
      const badge = l.certified ? '<span class="badge badge-green">✓ CERTIFIÉ</span>' : (l.is_pro ? '<span class="badge badge-orange">PRO</span>' : '');
      return `
      <div class="listing-card" onclick="MarketplaceView.showDetail('${l.id}')">
        <div class="listing-img">${l.emoji || '⚙️'}<div class="listing-img-badge">${badge}</div></div>
        <div class="listing-body">
          <div class="listing-cat">${l.category || 'Produit industriel'}</div>
          <div class="listing-title">${l.title}</div>
          <div class="listing-supplier">🏭 ${supplierName}${loc ? ' · ' + loc : ''}</div>
          <div class="listing-footer">
            <div class="listing-price">${price} <span>/ ${l.price_unit}</span></div>
            <div class="rating-row"><span class="stars">★</span>${l.supplier_rating?.toFixed?.(1) || '5,0'} <span style="color:var(--text3)">(${l.supplier_reviews || 0})</span></div>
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
      console.error('Produit introuvable (démo)', id);
      Utils.toast('❌ Impossible de charger ce produit (démo).');
      return;
    }

    App.state.currentListing = l;
    const priceUnit = (l.price_cents / 100);
    const priceLabel = priceUnit.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
    const supplierName = l.company || `${l.first_name || ''} ${l.last_name || ''}`.trim();
    const loc = l.supplier_location || '';

    document.getElementById('view-detail').innerHTML = `
      <div class="inner">
        <div class="back-btn" onclick="Router.navigate('marketplace')">← Retour marketplace</div>
        <div class="detail-layout">
          <div>
            <div class="detail-img">${l.emoji || '⚙️'}</div>
            <div class="detail-cat">${l.catLabel || l.category || 'Produit industriel'} ${l.certified?'<span class="badge badge-teal">✓ Certifié</span>':''}</div>
            <h1 class="detail-title">${l.title}</h1>
            <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px">
              <span style="font-size:13px;color:var(--text2)">🏭 <strong>${supplierName}</strong>${loc ? ' · ' + loc : ''}</span>
              <span class="rating-row"><span class="stars">★</span>${l.supplier_rating?.toFixed?.(1) || '5,0'} <span style="color:var(--text3)">(${l.supplier_reviews || 0})</span></span>
            </div>
            <p class="detail-desc">${l.description || ''}</p>
          </div>
          <div>
            <div class="buy-panel">
              <div class="label-mono" style="margin-bottom:6px">PRIX UNITAIRE</div>
              <div class="buy-price">${priceLabel} <span>/ ${l.price_unit}</span></div>
              <div style="font-size:11px;color:var(--text3);margin-bottom:14px">Délai : ${l.lead_time || 'À définir avec le fournisseur'}</div>
              <div class="qty-row">
                <span class="label-mono">Quantité</span>
                <div class="qty-ctrl">
                  <div class="qty-btn" onclick="MarketplaceView.chgQty(-1)">−</div>
                  <input class="qty-num" id="qty-inp" value="1" oninput="MarketplaceView.setQty(this.value)">
                  <div class="qty-btn" onclick="MarketplaceView.chgQty(1)">+</div>
                </div>
              </div>
              <div class="info-box orange" id="commission-box" style="margin-bottom:16px">
                <div class="commission-row"><span>Sous-total</span><span id="sub-tot" style="font-family:var(--font-mono)">${Utils.fmtPrice(priceUnit)}</span></div>
                <div class="commission-row"><span>Commission (17%)</span><span id="com-amt" style="font-family:var(--font-mono);color:var(--text3)">−${(priceUnit*.17).toFixed(2)}€</span></div>
                <div class="commission-row total"><span>Total</span><span id="tot-ttc" style="font-family:var(--font-mono);color:var(--orange)">${Utils.fmtPrice(priceUnit)}</span></div>
              </div>
              <button class="btn btn-primary btn-full btn-lg" onclick="MarketplaceView.openOrder()">Commander →</button>
              <div class="trust-badges">
                ${this.isFallbackDemo ? `<div class="trust-item"><span class="trust-icon">🧪</span>Mode fallback — données locales</div>` : `<div class="trust-item"><span class="trust-icon">🔒</span>Paiement Stripe (mode test)</div>`}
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
      <p>Paiement sécurisé via Stripe. La commission IndustrialFlex (17%) est prélevée automatiquement, le solde est versé au fournisseur via Stripe Connect.</p>
      <div style="background:var(--card2);border-radius:8px;padding:14px;margin-bottom:4px;font-size:13px;line-height:2">
        <div style="display:flex;justify-content:space-between"><span style="color:var(--text2)">Produit</span><span><strong>${l.title}</strong></span></div>
        <div style="display:flex;justify-content:space-between"><span style="color:var(--text2)">Quantité</span><span style="font-family:var(--font-mono)">${App.state.qty} ${l.price_unit}</span></div>
        <div style="display:flex;justify-content:space-between"><span style="color:var(--text2)">Commission (17%)</span><span style="font-family:var(--font-mono);color:var(--text3)">−${(tot*.17).toFixed(2)}€</span></div>
        <div style="display:flex;justify-content:space-between;padding-top:8px;border-top:1px solid var(--border);font-weight:600"><span>Total à payer</span><span style="font-family:var(--font-mono);color:var(--orange);font-size:16px">${Utils.fmtPrice(tot)}</span></div>
      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost" onclick="Utils.closeModal('modal-order')">Annuler</button>
        <button class="btn btn-primary" onclick="MarketplaceView.confirmAndPay()">Confirmer & Payer →</button>
      </div>
    </div>`);
  },

  async confirmAndPay() {
    const listing = App.state.currentListing;
    const qty = App.state.qty || 1;

    if (!listing?.id) {
      Utils.toast('❌ Produit introuvable');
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
      console.error('Erreur commande live, fallback démo', err);

      const unit = (listing.price_cents || 0) / 100;
      const gmv = unit * qty;
      const net = gmv * (1 - 0.17);

      const nextRefNum = 1000 + (DB.orders?.length || 0) + 1;
      const ref = `#CMD-${nextRefNum}`;

      DB.orders = DB.orders || [];
      DB.orders.unshift({
        ref,
        product: listing.title,
        supplier: listing.company || listing.supplier || 'Fournisseur',
        gmv: Math.round(gmv * 100) / 100,
        net: Math.round(net * 100) / 100,
        date: new Date().toISOString().slice(0, 10),
        status: 'pending',
      });

      Utils.closeModal('modal-order');
      Utils.toast('⚠️ Commande créée en mode fallback (démo)');
      Router.navigate('orders');
    }
  }
};



// NOTE: Les autres vues (Orders/Listings/Messages/PostForms) sont dans leurs fichiers dédiés.
