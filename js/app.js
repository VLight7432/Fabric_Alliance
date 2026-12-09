// js/app.js — App bootstrap & shell builder

const App = {
  state: {
    role: 'buyer',
    regRole: 'buyer',
    currentListing: null,
    qty: 1,
    demoMode: false,
  },

  isProviderRole(role = this.state.role) {
    return role === 'supplier' || role === 'expert';
  },

  roleLabel(role = this.state.role) {
    return role === 'expert' ? 'Expert' : role === 'supplier' ? 'Fournisseur' : 'Acheteur';
  },

  init() {
    this.bindGlobalEvents();
    this.initPrivacyConsent();
    window.addEventListener('error', event => {
      Utils.log('error', 'frontend.error', {
        message: event.message,
        source: event.filename,
        line: event.lineno,
      });
    });
    window.addEventListener('unhandledrejection', event => {
      Utils.log('error', 'frontend.unhandled_rejection', {
        message: event.reason instanceof Error ? event.reason.message : String(event.reason),
      });
    });
    DemoStore.initialize();
    AuthView.init();
  },

  initPrivacyConsent() {
    const banner = document.getElementById('privacy-consent');
    if (!banner || localStorage.getItem('industrialflex.privacy-consent.v1')) return;
    banner.hidden = false;
  },

  bindGlobalEvents() {
    if (this.globalEventsBound) return;
    this.globalEventsBound = true;
    document.addEventListener('click', event => {
      const target = event.target.closest('[data-route],[data-role-switch],[data-auth-page],[data-toast],[data-auth-action],[data-notification-id],[data-notification-action],[data-order-action],[data-order-filter],[data-invoice-action],[data-payment-action],[data-stripe-action],[data-message-action],[data-message-conversation],[data-form-action],[data-market-action],[data-capacity-action],[data-expertise-action],[data-settings-action],[data-commercial-action],[data-consent-action]');
      if (!target) return;
      if (target.dataset.route) {
        event.preventDefault();
        const params = target.dataset.caseId ? { caseId: target.dataset.caseId } : {};
        Router.navigate(target.dataset.route, params);
      } else if (target.dataset.roleSwitch) {
        event.preventDefault();
        DemoStore.switchRole(target.dataset.roleSwitch);
      } else if (target.dataset.authPage) {
        event.preventDefault();
        Router.showAuthPage(target.dataset.authPage);
      } else if (target.dataset.toast) {
        event.preventDefault();
        Utils.toast(target.dataset.toast);
      } else if (target.dataset.authAction) {
        event.preventDefault();
        const action = target.dataset.authAction;
        if (action === 'select-role') AuthView.selectRole(target.dataset.role);
        if (action === 'select-register-role') AuthView.selectRegRole(target.dataset.role);
        if (action === 'login') AuthView.doLogin();
        if (action === 'fill-test') AuthView.fillTestCredentials();
        if (action === 'demo') AuthView.enterDemo();
        if (action === 'register') AuthView.doRegister();
        if (action === 'show-login') Router.showAuthPage('login');
        if (action === 'show-register') Router.showAuthPage('register');
      } else if (target.dataset.notificationId) {
        event.preventDefault();
        NotificationsView.open(target.dataset.notificationId);
      } else if (target.dataset.notificationAction) {
        event.preventDefault();
        if (target.dataset.notificationAction === 'mark-all') NotificationsView.markAll();
        if (target.dataset.notificationAction === 'filter') NotificationsView.setFilter(target.dataset.filter);
      } else if (target.dataset.orderFilter) {
        event.preventDefault();
        OrdersView.filter(target.dataset.orderFilter, target);
      } else if (target.dataset.orderAction) {
        event.preventDefault();
        const ref = target.dataset.orderRef;
        const action = target.dataset.orderAction;
        if (action === 'open') OrdersView.open(ref);
        if (action === 'workflow') OrdersView.openWorkflow(ref);
        if (action === 'messages') OrdersView.openMessages(ref);
        if (action === 'invoice') OrdersView.openInvoice(ref);
        if (action === 'close') Utils.closeModal('modal-order');
        if (['accept', 'ship', 'receive', 'dispute'].includes(action)) OrdersView.act(ref, action);
      } else if (target.dataset.invoiceAction) {
        event.preventDefault();
        if (target.dataset.invoiceAction === 'print') InvoicesView.print(target.dataset.invoiceId);
        if (target.dataset.invoiceAction === 'open') InvoicesView.open(target.dataset.invoiceId);
        if (target.dataset.invoiceAction === 'close') Utils.closeModal(target.dataset.modal || 'modal-contact');
      } else if (target.dataset.paymentAction) {
        event.preventDefault();
        if (target.dataset.paymentAction === 'route') Router.navigate(target.dataset.route);
      } else if (target.dataset.stripeAction) {
        event.preventDefault();
        if (target.dataset.stripeAction === 'submit') StripeAPI._submitPayment();
        if (target.dataset.stripeAction === 'connect') StripeAPI.startConnectOnboarding();
        if (target.dataset.stripeAction === 'dashboard') {
          StripeAPI.getExpressDashboardLink().then(url => window.open(url));
        }
      } else if (target.dataset.messageConversation) {
        event.preventDefault();
        MessagesView.selectConv(target.dataset.messageConversation);
      } else if (target.dataset.messageAction === 'send') {
        event.preventDefault();
        MessagesView.send();
      } else if (target.dataset.formAction) {
        event.preventDefault();
        const match = target.dataset.formAction.match(/^PostForms\.([A-Za-z0-9_]+)\(\)$/);
        const handler = match && PostForms[match[1]];
        if (typeof handler !== 'function') {
          Utils.log('error', 'form.unknown_action', {
            action: target.dataset.formAction,
          });
          Utils.toast('Action de formulaire indisponible.', 'error');
          return;
        }
        handler.call(PostForms);
      } else if (target.dataset.marketAction) {
        event.preventDefault();
        const [action, value] = target.dataset.marketAction.split(':');
        if (action === 'category') MarketplaceView.setCat(value, target);
        if (action === 'detail') MarketplaceView.showDetail(value);
        if (action === 'qty') MarketplaceView.chgQty(Number(value));
        if (action === 'order') MarketplaceView.openOrder();
        if (action === 'quote') MarketplaceView.openQuoteRequest();
        if (action === 'confirm') MarketplaceView.confirmAndPay();
        if (action === 'submit-quote') MarketplaceView.submitQuoteRequest();
        if (action === 'payment') MarketplaceView.completeDemoPayment();
        if (action === 'close') Utils.closeModal('modal-order');
      } else if (target.dataset.capacityAction) {
        event.preventDefault();
        const [action, value] = target.dataset.capacityAction.split(':');
        if (action === 'tab') CapacityView.showTab(value, target);
        if (action === 'sector') CapacityView.setSector(value, target);
        if (action === 'detail') CapacityView.showDetail(value);
        if (action === 'need') CapacityView.showNeedDetail(value);
        if (action === 'messages') Router.navigate('messages');
        if (action === 'open-consultation') DemoStore.openConsultation(value);
        if (action === 'contact') CapacityView.openContactModal(value, target.dataset.need || 'votre besoin', target.dataset.capacityId);
        if (action === 'accept') {
          CapacityView.acceptProposal(value, target.dataset.need);
        }
        if (action === 'proposal-modal') CapacityView.openProposalModal(value);
        if (action === 'send-request') CapacityView.sendCapacityRequest(target.dataset.company, target.dataset.need, target.dataset.capacityId);
        if (action === 'submit') CapacityView.submitProposal(value);
        if (action === 'close') Utils.closeModal('modal-contact');
      } else if (target.dataset.expertiseAction) {
        event.preventDefault();
        const [action, value] = target.dataset.expertiseAction.split(':');
        if (action === 'tab') ExpertiseView.showTab(value, target);
        if (action === 'domain') ExpertiseView.setDomain(value, target);
        if (action === 'detail') ExpertiseView.showDetail(value);
        if (action === 'mission') ExpertiseView.showMissionModal(value);
        if (action === 'messages') Router.navigate('messages');
        if (action === 'open-consultation') DemoStore.openConsultation(value);
        if (action === 'contact') ExpertiseView.openContactExpert(value);
        if (action === 'send-request') ExpertiseView.sendExpertRequest(value);
        if (action === 'accept') {
          ExpertiseView.acceptProposal(value, target.dataset.mission);
        }
        if (action === 'proposal-modal') ExpertiseView.openMissionProposalModal(value);
        if (action === 'submit') ExpertiseView.submitMissionProposal(value);
        if (action === 'close') Utils.closeModal('modal-contact');
      } else if (target.dataset.consentAction) {
        event.preventDefault();
        localStorage.setItem('industrialflex.privacy-consent.v1', target.dataset.consentAction);
        const banner = document.getElementById('privacy-consent');
        if (banner) banner.hidden = true;
      } else if (target.dataset.settingsAction) {
        event.preventDefault();
        if (target.dataset.settingsAction === 'save-profile') SettingsView.saveProfile();
        if (target.dataset.settingsAction === 'create-machine-connector') SettingsView.createMachineConnector();
        if (target.dataset.settingsAction === 'revoke-machine-connector') SettingsView.revokeMachineConnector(target.dataset.connectorId);
        if (target.dataset.settingsAction === 'export-data') SettingsView.exportData();
        if (target.dataset.settingsAction === 'delete-account') SettingsView.deleteAccount();
        if (target.dataset.settingsAction === 'reset') SettingsView.reset();
      } else if (target.dataset.commercialAction) {
        event.preventDefault();
        const [action, value] = target.dataset.commercialAction.split(':');
        if (action === 'tab') CommercialView.setTab(value);
        if (action === 'submit') CommercialView.submit(value);
      }
    });
    document.addEventListener('change', event => {
      const cvInput = event.target.closest('[data-expert-cv]');
      if (cvInput) {
        PostForms.handleCvChange(cvInput.files?.[0]);
        return;
      }
      const documentInput = event.target.closest('[data-case-document]');
      if (documentInput) {
        WorkflowView.handleDocumentChange(documentInput);
        return;
      }
      const target = event.target.closest('[data-settings-preference]');
      if (target) {
        const value = target.dataset.frameworkId
          ? { id: target.dataset.frameworkId, checked: target.checked }
          : target.type === 'checkbox' ? target.checked : target.value;
        SettingsView.updatePreference(target.dataset.settingsPreference, value);
        return;
      }
      const availability = event.target.closest('[data-capacity-availability]');
      if (availability) {
        CapacityView.updateAvailability(availability.dataset.capacityAvailability, availability.value);
        CapacityView.showDetail(availability.dataset.capacityAvailability);
      }
    });
    document.addEventListener('input', event => {
      const target = event.target;
      if (target.matches('[data-capacity-search]')) CapacityView.applyFilters();
      if (target.matches('[data-expertise-search]')) ExpertiseView.applyFilters();
      if (target.matches('[data-market-search]')) MarketplaceView.filter();
      if (target.matches('[data-market-quantity]')) MarketplaceView.setQty(target.value);
    });
    document.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      const input = event.target.closest('[data-message-input]');
      if (input) {
        event.preventDefault();
        MessagesView.send();
      }
    });
  },

  buildShell() {
    this.buildTopNav();
    this.buildSidebar();
  },

  buildTopNav() {
    const isSup = this.isProviderRole();
    const notifications = DemoStore.unreadNotificationCount();
    document.getElementById('topnav').innerHTML = `
      <div class="topnav-brand-group">
        <div class="nav-logo" data-route="dashboard" role="button" tabindex="0">
          <div class="nav-logo-icon">IF</div>
          <span class="nav-logo-name">Fabric'alliance</span>
          <span class="nav-logo-badge">ESPACE B2B</span>
        </div>
        <div class="nav-context"><span class="label-mono">ENTREPRISE</span><strong>Mon entreprise</strong><span class="nav-context-separator">/</span><span class="label-mono">${this.roleLabel().toUpperCase()}</span></div>
      </div>
      <div class="nav-right">
        <button class="nav-notif" data-route="notifications" aria-label="Notifications${notifications ? `, ${notifications} non lue${notifications > 1 ? 's' : ''}` : ''}">
          NOTIF<span class="badge">${notifications}</span>
        </button>
        <button class="nav-role-badge" data-role-switch="${this.state.role === 'expert' ? 'supplier' : isSup ? 'buyer' : 'supplier'}" ${this.state.demoMode ? '' : 'hidden'}>
          ${this.roleLabel().toUpperCase()} · Basculer
        </button>
        ${this.state.demoMode && this.state.role !== 'expert' ? '<button class="nav-role-badge" data-role-switch="expert">EXPERT · Ouvrir</button>' : ''}
        <div class="nav-role-badge" ${this.state.demoMode ? 'hidden' : ''}>${this.roleLabel().toUpperCase()}</div>
        <button class="nav-avatar" data-route="settings" aria-label="Ouvrir mes paramètres">${this.state.role === 'expert' ? 'E' : isSup ? 'F' : 'A'}</button>
        <button class="nav-logout" data-auth-page="login">Déconnexion</button>
      </div>
    `;
  },

  buildSidebar() {
    DemoStore.initialize();
    const isSup = this.isProviderRole();
    const messageCount = DemoStore.unreadMessageCount();
    const workflowCount = DemoStore.workflowNeedsAction() ? 1 : 0;
    const orderCount = this.state.role === 'expert'
      ? (DB.missionRequests || []).filter(proposal => proposal.expertId === DemoStore.expert.id && proposal.status === 'accepted').length
      : isSup
        ? (DB.orders || []).filter(order => order.demoSupplierId === DemoStore.account(this.state.role).id).length
      : (DB.orders || []).length;
    document.getElementById('sidebar').innerHTML = `
      <div class="sidebar-section">
        <div class="sidebar-section-label">Pilotage</div>
        <button class="sidebar-item" data-view="dashboard" data-route="dashboard">
          <span class="icon">01</span> Tableau de bord
        </button>
        <button class="sidebar-item" data-view="marketplace" data-route="marketplace">
          <span class="icon">02</span> Catalogue industriel
          <span class="sidebar-count">${DB.listings.length}</span>
        </button>
      </div>

      ${this.state.role !== 'expert' ? `
      <div class="sidebar-divider"></div>

      <div class="sidebar-section">
        <div class="sidebar-section-label">Consultations · Production</div>
        <button class="sidebar-item" data-view="capacity" data-route="capacity">
          <span class="icon">03</span> Capacités & besoins
          <span class="sidebar-count sidebar-count-teal">${DB.capacities.length}</span>
        </button>
        ${this.state.role === 'supplier' ? `
        <button class="sidebar-item" data-view="post-capacity" data-route="post-capacity">
          <span class="icon">+</span> Publier capacité
        </button>` : `
        <button class="sidebar-item" data-view="post-need" data-route="post-need">
          <span class="icon">BN</span> Mon besoin
        </button>`}
      </div>

      <div class="sidebar-divider"></div>` : ''}

      <div class="sidebar-section">
        <div class="sidebar-section-label">${this.state.role === 'expert' ? 'Pilotage · Expertise' : 'Consultations · Expertise'}</div>
        <button class="sidebar-item" data-view="expertise" data-route="expertise">
          <span class="icon">04</span> Expertise technique
          <span class="sidebar-count sidebar-count-purple">${DB.experts.length}</span>
        </button>
        ${isSup ? `
        <button class="sidebar-item" data-view="post-expert" data-route="post-expert">
          <span class="icon">+</span> Mon profil expert
        </button>` : ''}
        ${!isSup ? `
        <button class="sidebar-item" data-view="post-mission" data-route="post-mission">
          <span class="icon">+</span> Publier une mission
        </button>` : ''}
      </div>

      <div class="sidebar-divider"></div>

      <div class="sidebar-section">
        <div class="sidebar-section-label">${this.state.role === 'expert' ? 'Expertise & documents' : 'Exécution & documents'}</div>
        ${this.state.role === 'supplier' ? `
        <button class="sidebar-item" data-view="listings" data-route="listings">
          <span class="icon">AN</span> Mes annonces
        </button>
        <button class="sidebar-item" data-view="orders" data-route="orders">
          <span class="icon">05</span> Commandes clients
          <span class="sidebar-count">${orderCount}</span>
        </button>` : `
        <button class="sidebar-item" data-view="orders" data-route="orders">
          <span class="icon">05</span> ${this.state.role === 'expert' ? 'Missions engagées' : 'Mes commandes'}
          <span class="sidebar-count">${orderCount}</span>
        </button>`}
        <button class="sidebar-item" data-view="invoices" data-route="invoices">
          <span class="icon">06</span> Factures & paiements
          <span class="sidebar-count">${(DB.invoices || []).length}</span>
        </button>
        <button class="sidebar-item" data-view="commercial" data-route="commercial">
          <span class="icon">+</span> Créer un document
        </button>
        <button class="sidebar-item" data-view="messages" data-route="messages">
          <span class="icon">07</span> ${this.state.role === 'expert' ? 'Messages missions' : 'Messages contextualisés'}
          <span class="sidebar-count sidebar-count-orange">${messageCount}</span>
        </button>
        <button class="sidebar-item" data-view="workflow" data-route="workflow">
          <span class="icon">08</span> ${this.state.role === 'expert' ? 'Dossiers d’expertise' : 'Dossiers & preuves'}
          <span class="sidebar-count sidebar-count-teal">${workflowCount}</span>
        </button>
      </div>

      <div class="sidebar-bottom">
        <button class="sidebar-item sidebar-item-settings" data-view="settings" data-route="settings">
          <span class="icon">PR</span> Paramètres
        </button>
      </div>
    `;
  }
};

window.openConsultationWorkspace = (type, sourceId) => DemoStore.openConsultationWorkspace(type, sourceId);

// Bootstrap
document.addEventListener('DOMContentLoaded', () => App.init());
