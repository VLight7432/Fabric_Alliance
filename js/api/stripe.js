// js/api/stripe.js — Stripe.js client + Stripe Connect onboarding
// Dépendance : <script src="https://js.stripe.com/v3/"></script>

const StripeAPI = {
  _stripe: null,
  _elements: null,
  _paymentForm: null,

  // ── Initialisation ──────────────────────────────────────────
  init() {
    const key = window.ENV?.STRIPE_PUBLISHABLE_KEY || "pk_test_YOUR_KEY";
    if (typeof Stripe !== "function" || !/^pk_(test|live)_[A-Za-z0-9]{20,}$/.test(key)) {
      return false;
    }
    this._stripe = Stripe(key);
    return true;
  },

  // ════════════════════════════════════════
  // PAIEMENT — Checkout d'une commande
  // ════════════════════════════════════════

  /**
   * Crée un Payment Intent côté serveur (via Supabase Function)
   * et retourne le client_secret pour confirmer côté client
   */
  async createPaymentIntent({ listingId, quantity, deliveryAddress }) {
    const session = await Auth.getSession();
    if (!session?.access_token) {
      throw new Error("Vous devez être connecté pour payer.");
    }

    const { data, error } = await sb.functions.invoke("create-payment-intent", {
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
      body: {
        listing_id: listingId,
        quantity,
        delivery_address: deliveryAddress,
      },
    });
    if (error) {
      SupabaseConfig.logError("stripe.create_payment_intent", error);
      throw error;
    }
    return data; // { order, clientSecret }
  },

  /**
   * Monte l'interface de paiement Stripe Elements dans un conteneur DOM
   * Retourne un objet { submit, destroy } pour contrôler le formulaire
   */
  mountPaymentForm(containerId, { clientSecret, amount, onSuccess, onError }) {
    if (!this._stripe && !this.init()) {
      throw new Error("Stripe n'est pas configuré pour le paiement en ligne.");
    }

    const appearance = {
      theme: "stripe",
      variables: {
        colorPrimary: "#f15a2a",
        colorBackground: "#f8f7f3",
        colorText: "#1b1c1f",
        colorDanger: "#bb3428",
        fontFamily: "IBM Plex Sans, sans-serif",
        borderRadius: "2px",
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
          SupabaseConfig.logError("stripe.confirm_payment", error);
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
    if (error) {
      SupabaseConfig.logError("stripe.confirm_saved_card", error);
      throw new Error(error.message);
    }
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
    if (error) {
      SupabaseConfig.logError("stripe.connect_onboarding", error);
      throw error;
    }

    // Redirection vers le formulaire Stripe hébergé
    window.location.href = data.onboarding_url;
  },

  /**
   * Vérifie le statut du compte Connect du fournisseur courant
   */
  async getConnectStatus() {
    const { data, error } = await sb.functions.invoke("check-connect-status");
    if (error) {
      SupabaseConfig.logError("stripe.connect_status", error);
      throw error;
    }
    return data; // { onboarded, charges_enabled, payouts_enabled, requirements }
  },

  /**
   * Génère un lien vers le dashboard Stripe Express du fournisseur
   * (pour voir ses virements, ses paiements en cours…)
   */
  async getExpressDashboardLink() {
    const { data, error } = await sb.functions.invoke("stripe-express-dashboard");
    if (error) {
      SupabaseConfig.logError("stripe.express_dashboard", error);
      throw error;
    }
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
      <div class="modal stripe-payment-modal">
        <h3>Paiement sécurisé</h3>
        <div class="stripe-order-summary">
          <div class="stripe-summary-row">
            <span class="stripe-summary-muted">Commande</span>
            <span class="stripe-summary-strong">${order.listing?.title || "Commande Fabric'alliance"}</span>
          </div>
          <div class="stripe-summary-row">
            <span class="stripe-summary-muted">Quantité</span>
            <span class="stripe-summary-mono">${order.quantity}</span>
          </div>
          <div class="stripe-summary-total">
            <span class="stripe-summary-total-label">Total TTC</span>
            <span class="stripe-total-value">
              ${(order.gmv_cents / 100).toLocaleString("fr", { style: "currency", currency: "EUR" })}
            </span>
          </div>
        </div>

        <!-- Stripe Elements s'injecte ici -->
        <div id="stripe-payment-element" class="stripe-payment-element"></div>

        <div id="stripe-error" class="stripe-error" hidden></div>

        <div class="stripe-payment-actions">
          <button class="btn btn-ghost stripe-cancel-button" data-order-action="close">Annuler</button>
          <button class="btn btn-primary stripe-submit-button" id="stripe-submit-btn" data-stripe-action="submit">
            Payer maintenant →
          </button>
        </div>

        <div class="stripe-security-note">
          Paiement sécurisé par Stripe · Données chiffrées TLS
        </div>
      </div>
    `;
    modal.classList.add("active");
    modal.onclick = e => { if (e.target === modal) modal.classList.remove("active"); };

    // Monter Stripe Elements après que le DOM soit prêt
    setTimeout(() => {
      try {
        this._paymentForm = this.mountPaymentForm("stripe-payment-element", {
          clientSecret,
          onSuccess: () => {
            modal.classList.remove("active");
            Utils.toast("Paiement confirmé");
            onSuccess?.();
          },
          onError: (msg) => {
            const errEl = document.getElementById("stripe-error");
            errEl.textContent = msg;
            errEl.hidden = false;
            document.getElementById("stripe-submit-btn").disabled = false;
            document.getElementById("stripe-submit-btn").textContent = "Réessayer";
          },
        });
      } catch (err) {
        const errEl = document.getElementById("stripe-error");
        errEl.textContent = err.message || "Impossible d'initialiser le paiement Stripe.";
        errEl.hidden = false;
        const button = document.getElementById("stripe-submit-btn");
        button.disabled = true;
      }
    }, 50);
  },

  async _submitPayment() {
    const btn = document.getElementById("stripe-submit-btn");
    btn.disabled = true;
    btn.innerHTML = '<span class="stripe-processing-label">Traitement en cours…</span>';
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
        <div class="stripe-connect-banner stripe-connect-success">
          <div class="stripe-connect-copy">
            <div class="stripe-connect-title">Compte Stripe activé</div>
            <div class="stripe-connect-description">Vous recevrez vos virements J+7 après chaque livraison confirmée.</div>
          </div>
          <button class="btn btn-ghost btn-sm" data-stripe-action="dashboard">
            Voir mes virements →
          </button>
        </div>`;
    } else {
      el.innerHTML = `
        <div class="stripe-connect-banner stripe-connect-pending">
          <div class="stripe-connect-content">
            <div>
              <div class="stripe-connect-title">Activez votre compte pour recevoir des paiements</div>
              <div class="stripe-connect-description">
                Connectez votre IBAN via Stripe pour recevoir le paiement de vos commandes.
                Processus sécurisé, prend 5 minutes.
              </div>
              ${requirements.length ? `<ul class="stripe-requirements">${requirements.map(r=>`<li>${r}</li>`).join("")}</ul>` : ""}
            </div>
          </div>
          <button class="btn btn-primary btn-full" data-stripe-action="connect">
            Connecter mon compte bancaire →
          </button>
        </div>`;
    }
  },
};
