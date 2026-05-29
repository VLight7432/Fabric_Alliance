// js/api/stripe.js — Stripe.js client + Stripe Connect onboarding
// Dépendance : <script src="https://js.stripe.com/v3/"></script>

const StripeAPI = {
  _stripe: null,
  _elements: null,
  _paymentForm: null,

  // ── Initialisation ──────────────────────────────────────────
  init() {
    const key = window.ENV?.STRIPE_PUBLISHABLE_KEY || "pk_test_YOUR_KEY";
    this._stripe = Stripe(key);
  },

  // ════════════════════════════════════════
  // PAIEMENT — Checkout d'une commande
  // ════════════════════════════════════════

  /**
   * Crée un Payment Intent côté serveur (via Supabase Function)
   * et retourne le client_secret pour confirmer côté client
   */
  async createPaymentIntent({ amount, supplierId, supplierStripeAccountId, metadata }) {
    const session = await Auth.getSession();

    const { data, error } = await sb.functions.invoke("create-payment-intent", {
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
      body: {
        amount,                         // en centimes
        currency: "eur",
        supplier_stripe_account: supplierStripeAccountId,
        application_fee: Math.round(amount * 0.17), // commission 17%
        metadata,
      },
    });
    if (error) throw error;
    return data; // { id, client_secret }
  },

  /**
   * Monte l'interface de paiement Stripe Elements dans un conteneur DOM
   * Retourne un objet { submit, destroy } pour contrôler le formulaire
   */
  mountPaymentForm(containerId, { clientSecret, amount, onSuccess, onError }) {
    const appearance = {
      theme: "night",
      variables: {
        colorPrimary: "#f59e0b",
        colorBackground: "#1a2740",
        colorText: "#e8edf5",
        colorDanger: "#ef4444",
        fontFamily: "IBM Plex Sans, sans-serif",
        borderRadius: "8px",
      },
    };

    this._elements = this._stripe.elements({ clientSecret, appearance });

    const paymentElement = this._elements.create("payment", {
      layout: { type: "tabs", defaultCollapsed: false },
    });
    paymentElement.mount(`#${containerId}`);

    return {
      // Soumettre le paiement
      submit: async () => {
        const { error } = await this._stripe.confirmPayment({
          elements: this._elements,
          confirmParams: {
            return_url: `${window.location.origin}/order-confirmed`,
          },
          redirect: "if_required",
        });

        if (error) {
          onError?.(error.message);
          return { success: false, error: error.message };
        }

        onSuccess?.();
        return { success: true };
      },

      // Démonter le formulaire
      destroy: () => {
        paymentElement.destroy();
        this._elements = null;
      },
    };
  },

  /**
   * Paiement rapide avec carte enregistrée (1-click)
   */
  async confirmWithSavedCard(clientSecret, paymentMethodId) {
    const { paymentIntent, error } = await this._stripe.confirmCardPayment(clientSecret, {
      payment_method: paymentMethodId,
    });
    if (error) throw new Error(error.message);
    return paymentIntent;
  },

  // ════════════════════════════════════════
  // STRIPE CONNECT — Onboarding fournisseur
  // ════════════════════════════════════════

  /**
   * Lance le flux d'onboarding Stripe Connect pour un fournisseur/expert
   * Crée le compte Connect et redirige vers le formulaire Stripe
   */
  async startConnectOnboarding() {
    const { data, error } = await sb.functions.invoke("create-connect-account", {
      body: {
        return_url:  `${window.location.origin}/dashboard?stripe=success`,
        refresh_url: `${window.location.origin}/dashboard?stripe=refresh`,
      },
    });
    if (error) throw error;

    // Redirection vers le formulaire Stripe hébergé
    window.location.href = data.onboarding_url;
  },

  /**
   * Vérifie le statut du compte Connect du fournisseur courant
   */
  async getConnectStatus() {
    const { data, error } = await sb.functions.invoke("check-connect-status");
    if (error) throw error;
    return data; // { onboarded, charges_enabled, payouts_enabled, requirements }
  },

  /**
   * Génère un lien vers le dashboard Stripe Express du fournisseur
   * (pour voir ses virements, ses paiements en cours…)
   */
  async getExpressDashboardLink() {
    const { data, error } = await sb.functions.invoke("stripe-express-dashboard");
    if (error) throw error;
    return data.url;
  },

  // ════════════════════════════════════════
  // ABONNEMENTS — Pro & Enterprise
  // ════════════════════════════════════════

  /**
   * Crée ou met à jour un abonnement Stripe
   */
  async createSubscription(plan) {
    const priceIds = {
      pro:        window.ENV?.STRIPE_PRICE_PRO        || "price_pro_monthly",
      enterprise: window.ENV?.STRIPE_PRICE_ENTERPRISE || "price_enterprise_monthly",
    };

    const { data, error } = await sb.functions.invoke("create-subscription", {
      body: { price_id: priceIds[plan] },
    });
    if (error) throw error;
    return data; // { subscription_id, client_secret }
  },

  async cancelSubscription() {
    const { data, error } = await sb.functions.invoke("cancel-subscription");
    if (error) throw error;
    return data;
  },

  // ════════════════════════════════════════
  // UI HELPERS — Composants de paiement
  // ════════════════════════════════════════

  /**
   * Affiche la modal de paiement complète avec Stripe Elements
   * Usage : await StripeAPI.showPaymentModal({ order, clientSecret })
   */
  showPaymentModal({ order, clientSecret, onSuccess }) {
    const modal = document.getElementById("modal-order");
    modal.innerHTML = `
      <div class="modal" style="max-width:520px">
        <h3>💳 Paiement sécurisé</h3>
        <div style="background:var(--card2);border-radius:8px;padding:14px;margin-bottom:20px;font-size:13px">
          <div style="display:flex;justify-content:space-between;margin-bottom:6px">
            <span style="color:var(--text2)">Commande</span>
            <span style="font-weight:600">${order.listing?.title || "Commande IndustrialFlex"}</span>
          </div>
          <div style="display:flex;justify-content:space-between;margin-bottom:6px">
            <span style="color:var(--text2)">Quantité</span>
            <span style="font-family:var(--font-mono)">${order.quantity}</span>
          </div>
          <div style="display:flex;justify-content:space-between;padding-top:8px;border-top:1px solid var(--border)">
            <span style="font-weight:600">Total TTC</span>
            <span style="color:var(--orange);font-family:var(--font-mono);font-size:16px;font-weight:700">
              ${(order.gmv_cents / 100).toLocaleString("fr", { style: "currency", currency: "EUR" })}
            </span>
          </div>
        </div>

        <!-- Stripe Elements s'injecte ici -->
        <div id="stripe-payment-element" style="margin-bottom:20px"></div>

        <div id="stripe-error" style="color:var(--red);font-size:12px;margin-bottom:12px;display:none"></div>

        <div style="display:flex;gap:10px">
          <button class="btn btn-ghost" style="flex:1" onclick="Utils.closeModal('modal-order')">Annuler</button>
          <button class="btn btn-primary" style="flex:2" id="stripe-submit-btn" onclick="StripeAPI._submitPayment()">
            🔒 Payer maintenant →
          </button>
        </div>

        <div style="display:flex;align-items:center;justify-content:center;gap:8px;margin-top:14px;font-size:11px;color:var(--text3)">
          <span>🔒</span> Paiement sécurisé par Stripe · Données chiffrées TLS
        </div>
      </div>
    `;
    modal.classList.add("active");
    modal.onclick = e => { if (e.target === modal) modal.classList.remove("active"); };

    // Monter Stripe Elements après que le DOM soit prêt
    setTimeout(() => {
      this._paymentForm = this.mountPaymentForm("stripe-payment-element", {
        clientSecret,
        onSuccess: () => {
          modal.classList.remove("active");
          Utils.toast("✅ Paiement confirmé !");
          onSuccess?.();
        },
        onError: (msg) => {
          const errEl = document.getElementById("stripe-error");
          errEl.textContent = msg;
          errEl.style.display = "block";
          document.getElementById("stripe-submit-btn").disabled = false;
          document.getElementById("stripe-submit-btn").textContent = "🔒 Réessayer";
        },
      });
    }, 50);
  },

  async _submitPayment() {
    const btn = document.getElementById("stripe-submit-btn");
    btn.disabled = true;
    btn.innerHTML = '<span style="opacity:.7">Traitement en cours…</span>';
    await this._paymentForm?.submit();
  },

  /**
   * Widget d'onboarding Connect intégré dans le profil fournisseur
   */
  renderConnectBanner(containerId, { onboarded, requirements = [] }) {
    const el = document.getElementById(containerId);
    if (!el) return;

    if (onboarded) {
      el.innerHTML = `
        <div style="display:flex;align-items:center;gap:12px;padding:14px 16px;background:var(--green-soft);border:1px solid rgba(16,185,129,.25);border-radius:8px">
          <span style="font-size:20px">✅</span>
          <div style="flex:1">
            <div style="font-size:13px;font-weight:600;color:var(--green)">Compte Stripe activé</div>
            <div style="font-size:11px;color:var(--text2)">Vous recevrez vos virements J+7 après chaque livraison confirmée.</div>
          </div>
          <button class="btn btn-ghost btn-sm" onclick="StripeAPI.getExpressDashboardLink().then(url=>window.open(url))">
            Voir mes virements →
          </button>
        </div>`;
    } else {
      el.innerHTML = `
        <div style="padding:16px;background:var(--orange-soft);border:1px solid var(--orange-border);border-radius:8px">
          <div style="display:flex;align-items:flex-start;gap:12px;margin-bottom:12px">
            <span style="font-size:20px">⚠️</span>
            <div>
              <div style="font-size:13px;font-weight:600;color:var(--orange);margin-bottom:4px">Activez votre compte pour recevoir des paiements</div>
              <div style="font-size:12px;color:var(--text2);line-height:1.6">
                Connectez votre IBAN via Stripe pour recevoir le paiement de vos commandes.
                Processus sécurisé, prend 5 minutes.
              </div>
              ${requirements.length ? `<ul style="margin-top:8px;padding-left:16px;font-size:11px;color:var(--text3)">${requirements.map(r=>`<li>${r}</li>`).join("")}</ul>` : ""}
            </div>
          </div>
          <button class="btn btn-primary btn-full" onclick="StripeAPI.startConnectOnboarding()">
            🔗 Connecter mon compte bancaire →
          </button>
        </div>`;
    }
  },
};
