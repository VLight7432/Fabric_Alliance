// js/views/payment.js
// Vue : confirmation paiement (retour Stripe) — MVP

const PaymentView = {
  renderSuccess() {
    const root = document.getElementById('view-payment-success');
    if (!root) return;

    root.innerHTML = `
      <div class="inner-narrow">
        <div class="panel" style="text-align:center;padding:26px">
          <div style="font-size:42px;margin-bottom:10px">✅</div>
          <h1 style="margin-bottom:8px">Paiement confirmé</h1>
          <p style="color:var(--text2);margin-bottom:18px">Votre paiement a été enregistré. Vous pouvez suivre l'état de votre commande dans « Mes commandes ».</p>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
            <button class="btn btn-primary" onclick="Router.navigate('orders')">Voir mes commandes</button>
            <button class="btn btn-ghost" onclick="Router.navigate('marketplace')">Retour marketplace</button>
          </div>
        </div>
      </div>`;
  },

  renderCancel() {
    const root = document.getElementById('view-payment-cancel');
    if (!root) return;

    root.innerHTML = `
      <div class="inner-narrow">
        <div class="panel" style="text-align:center;padding:26px">
          <div style="font-size:42px;margin-bottom:10px">⚠️</div>
          <h1 style="margin-bottom:8px">Paiement annulé</h1>
          <p style="color:var(--text2);margin-bottom:18px">Le paiement n'a pas été finalisé. Vous pouvez réessayer depuis la fiche produit.</p>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
            <button class="btn btn-primary" onclick="Router.navigate('marketplace')">Retour marketplace</button>
          </div>
        </div>
      </div>`;
  }
};
