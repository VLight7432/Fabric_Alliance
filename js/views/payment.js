// js/views/payment.js
// Vue : confirmation paiement (retour Stripe) — MVP

const PaymentView = {
  renderSuccess() {
    const root = document.getElementById('view-payment-success');
    if (!root) return;

    root.innerHTML = `
      <div class="inner-narrow">
        <div class="panel payment-result">
          <h1 class="payment-result-title">Paiement confirmé</h1>
          <p class="payment-result-description">Votre paiement a été enregistré. Vous pouvez suivre l'état de votre commande dans « Mes commandes ».</p>
          <div class="payment-result-actions">
            <button class="btn btn-primary" data-payment-action="route" data-route="orders">Voir mes commandes</button>
            <button class="btn btn-ghost" data-payment-action="route" data-route="marketplace">Retour marketplace</button>
          </div>
        </div>
      </div>`;
  },

  renderCancel() {
    const root = document.getElementById('view-payment-cancel');
    if (!root) return;

    root.innerHTML = `
      <div class="inner-narrow">
        <div class="panel payment-result">
          <h1 class="payment-result-title">Paiement annulé</h1>
          <p class="payment-result-description">Le paiement n'a pas été finalisé. Vous pouvez réessayer depuis la fiche produit.</p>
          <div class="payment-result-actions">
            <button class="btn btn-primary" data-payment-action="route" data-route="marketplace">Retour marketplace</button>
          </div>
        </div>
      </div>`;
  }
};
