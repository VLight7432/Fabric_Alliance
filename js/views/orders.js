// js/views/orders.js
// Vue : liste des commandes (mode démo)

const OrdersView = {
  async render() {
    const root = document.getElementById('view-orders');
    if (!root) return;

    let orders = [];
    try {
      orders = await API.getOrders({ role: 'buyer', limit: 50 });
    } catch (err) {
      console.error('Orders live indisponible, fallback démo', err);
      orders = DB.orders || [];
      Utils.toast('⚠️ Mode fallback : commandes démo');
    }

    this._data = orders;

    root.innerHTML = `
      <div class="inner">
        <div class="page-header"><div class="page-header-left"><h1>Mes commandes</h1><p>Suivi de toutes vos transactions</p></div></div>
        <div class="tabs">
          <div class="tab active" onclick="OrdersView.filter('all',this)">Toutes (${orders.length})</div>
          <div class="tab" onclick="OrdersView.filter('progress',this)">En cours</div>
          <div class="tab" onclick="OrdersView.filter('done',this)">Livrées</div>
          <div class="tab" onclick="OrdersView.filter('pending',this)">En attente</div>
        </div>
        <div class="panel"><div class="table-wrap"><table id="orders-tbl">
          <tr><th>Réf.</th><th>Produit</th><th>Fournisseur</th><th>GMV</th><th>Net payé</th><th>Date</th><th>Statut</th><th></th></tr>
          ${this.rows(orders)}
        </table></div></div>
      </div>`;
  },

  rows(data) {
    const statusLabel = {
      pending: 'En attente',
      accepted: 'Acceptée',
      in_production: 'En production',
      shipped: 'Expédiée',
      delivered: 'Livrée',
      disputed: 'Litige',
      cancelled: 'Annulée',
      progress: 'En transit',
      done: 'Livré',
    };

    return (data || []).map(o => {
      const ref = o.reference || o.ref || '';
      const product = o.listing?.title || o.product || '';
      const supplier = o.supplier?.company || o.supplier_name || o.supplier || '';
      const gmvCents = (o.gmv_cents != null) ? o.gmv_cents : (o.gmv != null ? Math.round(Number(o.gmv) * 100) : 0);
      const netCents = (o.net_cents != null) ? o.net_cents : (o.net != null ? Math.round(Number(o.net) * 100) : 0);
      const date = String(o.created_at || o.date || '').slice(0, 10);
      const st = o.status || 'pending';

      const gmv = (gmvCents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
      const net = (netCents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });

      return `<tr>
        <td style="font-family:var(--font-mono);font-size:10px;color:var(--text3)">${ref}</td>
        <td style="font-weight:500">${product}</td>
        <td style="color:var(--text2)">${supplier}</td>
        <td style="font-family:var(--font-mono);color:var(--orange)">${gmv}</td>
        <td style="font-family:var(--font-mono);color:var(--text2)">${net}</td>
        <td style="font-family:var(--font-mono);font-size:10px;color:var(--text3)">${date}</td>
        <td><span class="status-badge ${st}"><span class="status-dot"></span>${statusLabel[st] || st}</span></td>
        <td>${st === 'delivered' ? `<button class="btn btn-ghost btn-sm" onclick=\"Utils.toast('⭐ Avis publié !')\"">Avis</button>` : ''}</td>
      </tr>`;
    }).join('');
  },

  filter(s, el) {
    document.querySelectorAll('#view-orders .tab').forEach(t => t.classList.remove('active'));
    el.classList.add('active');

    const data = this._data || [];
    const filtered = s === 'all' ? data : data.filter(o => {
      const st = o.status || 'pending';
      if (s === 'progress') return ['accepted', 'in_production', 'shipped'].includes(st) || st === 'progress';
      if (s === 'done') return st === 'delivered' || st === 'done';
      if (s === 'pending') return st === 'pending';
      return true;
    });

    document.getElementById('orders-tbl').innerHTML = `<tr><th>Réf.</th><th>Produit</th><th>Fournisseur</th><th>GMV</th><th>Net</th><th>Date</th><th>Statut</th><th></th></tr>` + this.rows(filtered);
  }
};
