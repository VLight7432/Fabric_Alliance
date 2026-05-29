// js/views/listings.js
// Vue : mes annonces (mode démo)

const ListingsView = {
  render() {
    const root = document.getElementById('view-listings');
    if (!root) return;

    root.innerHTML = `
      <div class="inner">
        <div class="page-header">
          <div class="page-header-left"><h1>Mes annonces</h1><p>Gérez votre catalogue (démo)</p></div>
          <button class="btn btn-primary" onclick="Router.navigate('post-listing')">+ Nouvelle annonce</button>
        </div>
        <div class="panel"><div class="table-wrap"><table>
          <tr><th>Annonce</th><th>Catégorie</th><th>Prix</th><th>Vues</th><th>Cmdes</th><th>Statut</th><th></th></tr>
          ${(DB.listings||[]).slice(0,8).map(l=>`<tr>
            <td style="font-weight:500">${l.emoji || ''} ${l.title}</td>
            <td><span class="badge badge-teal">${l.catLabel || l.cat || ''}</span></td>
            <td style="font-family:var(--font-mono);color:var(--orange)">${(l.price<10?l.price.toFixed(2):l.price.toLocaleString('fr'))}€/${l.unit}</td>
            <td style="font-family:var(--font-mono)">${Math.floor(Math.random()*400+50)}</td>
            <td style="font-family:var(--font-mono)">${Math.floor(Math.random()*30)}</td>
            <td><span class="status-badge done">Active</span></td>
            <td><button class="btn btn-ghost btn-sm" onclick="Utils.toast('✏️ Mode édition (démo)')">Modifier</button></td>
          </tr>`).join('')}
        </table></div></div>
      </div>`;
  }
};
