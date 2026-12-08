// js/views/listings.js
// Vue : mes annonces (mode démo)

const ListingsView = {
  async render() {
    const root = document.getElementById('view-listings');
    if (!root) return;
    DemoStore.initialize();
    let listings = DB.listings || [];
    let remoteLoaded = false;
    try {
      const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
      if (session && typeof SupabaseConfig !== 'undefined' && SupabaseConfig.isConfigured() && typeof API !== 'undefined') {
        const remote = await API.getMyListings();
        listings = remote.map(listing => ({
          ...listing,
          cat: listing.category,
          price: (listing.price_cents || 0) / 100,
          unit: listing.price_unit || 'unité',
          supplier: listing.supplier?.company || 'Mon entreprise',
          location: listing.supplier?.location || 'France',
          views: listing.view_count || 0,
          orderCount: listing.order_count || 0,
        }));
        DB.listings = listings;
        remoteLoaded = true;
      }
    } catch (error) {
      Utils.log('error', 'listings.load', { message: error?.message || String(error) });
      Utils.toast('Annonces locales utilisées : synchronisation indisponible.', 'error');
    }

    root.innerHTML = `
      <div class="inner">
        <div class="page-header">
          <div class="page-header-left"><h1>Mes annonces</h1><p>Gérez votre catalogue${remoteLoaded ? '' : ' (démo)'}</p></div>
          <button class="btn btn-primary" data-route="post-listing">+ Nouvelle annonce</button>
        </div>
        <div class="panel"><div class="table-wrap"><table>
          <tr><th>Annonce</th><th>Catégorie</th><th>Prix</th><th>Vues</th><th>Cmdes</th><th>Statut</th><th></th></tr>
          ${listings.slice(0,8).map(l=>`<tr>
            <td class="listing-title">${l.emoji || ''} ${l.title}</td>
            <td><span class="badge badge-teal">${l.catLabel || l.cat || ''}</span></td>
            <td class="listing-price">${(l.price<10?l.price.toFixed(2):l.price.toLocaleString('fr'))}€/${l.unit}</td>
            <td class="listing-metric">${l.views || 0}</td>
            <td class="listing-metric">${l.orderCount || 0}</td>
            <td><span class="status-badge ${l.status === 'pending_review' ? 'pending' : 'done'}">${l.status === 'pending_review' ? 'À valider' : 'Active'}</span></td>
            <td><button class="btn btn-ghost btn-sm" data-toast="${Utils.safeAttr(l.status === 'pending_review' ? 'Annonce en cours de validation' : 'Mode édition (démo)')}">${l.status === 'pending_review' ? 'Voir statut' : 'Modifier'}</button></td>
          </tr>`).join('')}
        </table></div></div>
      </div>`;
  }
};
