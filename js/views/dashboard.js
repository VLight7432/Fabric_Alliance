// js/views/dashboard.js
const DashboardView = {
  render() {
    const isSup = App.state.role === 'supplier';
    const v = document.getElementById('view-dashboard');
    v.innerHTML = isSup ? this.supplierHTML() : this.buyerHTML();
  },
  buyerHTML() {
    return `<div class="inner">
      <div class="page-header"><div class="page-header-left"><h1>Tableau de bord</h1><p>Bienvenue sur IndustrialFlex — 3 modules disponibles</p></div></div>
      <div class="kpi-grid">
        <div class="kpi-card kpi-orange"><div class="kpi-label">Commandes totales</div><div class="kpi-val">12</div><div class="kpi-delta">↑ +3 ce mois</div></div>
        <div class="kpi-card kpi-teal"><div class="kpi-label">Volume d'achats</div><div class="kpi-val">148K€</div><div class="kpi-delta">↑ +22% vs N-1</div></div>
        <div class="kpi-card kpi-purple"><div class="kpi-label">Missions expertes</div><div class="kpi-val">2</div><div class="kpi-delta">↑ 1 en cours</div></div>
        <div class="kpi-card kpi-green"><div class="kpi-label">Matching capacités</div><div class="kpi-val">4</div><div class="kpi-delta neutral">Correspondances actives</div></div>
      </div>
      <div class="grid-2" style="margin-bottom:16px">
        <div class="panel" style="cursor:pointer" onclick="Router.navigate('marketplace')">
          <div class="panel-title">🛒 Marketplace <span class="panel-action">Explorer →</span></div>
          <p style="font-size:13px;color:var(--text2);margin-bottom:12px">3 840 produits industriels disponibles. Composants, outillage, matières premières.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">${['⚙️ Mécanique','🏗️ Métallurgie','⚡ Électrique','💧 Hydraulique'].map(c=>`<span class="chip" style="font-size:11px">${c}</span>`).join('')}</div>
        </div>
        <div class="panel" style="cursor:pointer" onclick="Router.navigate('capacity')">
          <div class="panel-title"><span style="color:var(--teal)">⚙️ Capacités production</span> <span class="panel-action">Voir →</span></div>
          <p style="font-size:13px;color:var(--text2);margin-bottom:12px">Connectez vos besoins aux capacités disponibles : tournage, découpe, injection, bobinage…</p>
          <div style="display:flex;gap:10px">${DB.capacities.slice(0,2).map(c=>`<div style="flex:1;padding:10px;background:var(--card2);border-radius:7px;border:1px solid var(--border)"><div style="font-size:18px">${c.emoji}</div><div style="font-size:11px;font-weight:600;margin-top:4px">${c.title.substring(0,28)}…</div>${Utils.availBadge(c.availability)}</div>`).join('')}</div>
        </div>
      </div>
      <div class="panel" style="cursor:pointer" onclick="Router.navigate('expertise')">
        <div class="panel-title"><span style="color:var(--purple)">🔬 Expertise technique</span> <span class="panel-action">Trouver un expert →</span></div>
        <div style="display:flex;gap:12px;overflow-x:auto;padding-bottom:4px">
          ${DB.experts.slice(0,4).map(e=>`<div style="flex-shrink:0;width:180px;padding:14px;background:var(--card2);border:1px solid var(--border);border-radius:8px">
            <div style="font-size:24px;margin-bottom:6px">${e.emoji}</div>
            <div style="font-family:var(--font-display);font-size:13px;font-weight:700;margin-bottom:3px">${e.name}</div>
            <div style="font-size:10px;color:var(--text3);margin-bottom:8px">${e.title.substring(0,30)}…</div>
            <div style="font-family:var(--font-display);font-size:13px;font-weight:700;color:var(--orange)">${e.rate.toLocaleString('fr')}€/j</div>
          </div>`).join('')}
        </div>
      </div>
      <div class="panel">
        <div class="panel-title">Commandes récentes <span class="panel-action" onclick="Router.navigate('orders')">Tout voir →</span></div>
        <div class="table-wrap"><table><tr><th>Réf.</th><th>Produit</th><th>Montant</th><th>Statut</th></tr>
        ${DB.orders.slice(0,3).map(o=>`<tr><td style="font-family:var(--font-mono);font-size:10px;color:var(--text3)">${o.ref}</td><td>${o.product}</td><td style="font-family:var(--font-mono);color:var(--orange)">${o.gmv.toLocaleString('fr')}€</td><td><span class="status-badge ${o.status}">${{pending:'En attente',progress:'En transit',done:'Livré'}[o.status]}</span></td></tr>`).join('')}
        </table></div>
      </div>
    </div>`;
  },
  supplierHTML() {
    return `<div class="inner">
      <div class="page-header"><div class="page-header-left"><h1>Mon espace fournisseur</h1><p>Performance de votre activité ce mois</p></div></div>
      <div class="kpi-grid">
        <div class="kpi-card kpi-orange"><div class="kpi-label">GMV ce mois</div><div class="kpi-val">38 200€</div><div class="kpi-delta">↑ +18%</div></div>
        <div class="kpi-card kpi-green"><div class="kpi-label">Net perçu</div><div class="kpi-val">31 706€</div><div class="kpi-delta">Après commission 17%</div></div>
        <div class="kpi-card kpi-teal"><div class="kpi-label">Capacités publiées</div><div class="kpi-val">2</div><div class="kpi-delta">1 demande en attente</div></div>
        <div class="kpi-card kpi-purple"><div class="kpi-label">Note fournisseur</div><div class="kpi-val">4.9 ★</div><div class="kpi-delta">47 avis</div></div>
      </div>
      <div class="grid-2" style="margin-bottom:16px">
        <div class="panel"><div class="panel-title">Commandes à traiter</div>
          <div style="display:flex;flex-direction:column;gap:10px">
            <div style="padding:12px;background:var(--orange-soft);border:1px solid var(--orange-border);border-radius:8px">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px"><span style="font-size:13px;font-weight:500">Roulements ×200</span><span class="status-badge pending">À valider</span></div>
              <div style="font-size:11px;color:var(--text3);font-family:var(--font-mono)">Forge Alsace · 3 400€</div>
              <div style="display:flex;gap:8px;margin-top:8px">
                <button class="btn btn-green btn-sm" onclick="Utils.toast('✅ Commande acceptée !')">Accepter</button>
                <button class="btn btn-danger btn-sm" onclick="Utils.toast('❌ Commande refusée')">Refuser</button>
              </div>
            </div>
            <div style="padding:12px;background:var(--teal-soft);border:1px solid rgba(14,165,200,.2);border-radius:8px">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px"><span style="font-size:13px;font-weight:500">Tôles galva 500kg</span><span class="status-badge progress">En préparation</span></div>
              <div style="font-size:11px;color:var(--text3);font-family:var(--font-mono)">Métal Ouest · 7 200€</div>
              <div style="margin-top:8px"><button class="btn btn-teal btn-sm" onclick="Utils.toast('📦 Expédié !')">Marquer expédié</button></div>
            </div>
          </div>
        </div>
        <div class="panel"><div class="panel-title">Mes capacités publiées <span class="panel-action" onclick="Router.navigate('capacity')">Gérer →</span></div>
          ${DB.capacities.slice(0,2).map(c=>`<div style="padding:12px;background:var(--card2);border-radius:8px;border:1px solid var(--border);margin-bottom:8px">
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px"><span style="font-size:20px">${c.emoji}</span><div><div style="font-size:13px;font-weight:600">${c.title}</div><div style="font-size:10px;color:var(--text3)">${c.priceRange}</div></div></div>
            ${Utils.availBadge(c.availability)}
          </div>`).join('')}
          <button class="btn btn-teal btn-full btn-sm" style="margin-top:4px" onclick="Router.navigate('post-capacity')">+ Ajouter une capacité</button>
        </div>
      </div>
    </div>`;
  }
};
