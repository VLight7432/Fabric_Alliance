// js/router.js — Navigation & view management

const Router = {
  current: null,
  currentParams: {},
  roleAccess: {
    buyer: new Set(['dashboard', 'marketplace', 'capacity', 'expertise', 'orders', 'invoices', 'post-need', 'post-mission', 'messages', 'workflow', 'commercial', 'notifications', 'settings', 'payment-success', 'payment-cancel']),
    supplier: new Set(['dashboard', 'marketplace', 'capacity', 'expertise', 'orders', 'invoices', 'listings', 'post-listing', 'post-capacity', 'post-expert', 'messages', 'workflow', 'commercial', 'notifications', 'settings', 'payment-success', 'payment-cancel']),
    expert: new Set(['dashboard', 'expertise', 'orders', 'invoices', 'post-expert', 'messages', 'workflow', 'commercial', 'notifications', 'settings', 'payment-success', 'payment-cancel']),
  },

  readLocation() {
    const raw = window.location.hash.replace(/^#/, '');
    if (!raw) return { view: null, params: {} };
    const [view, query = ''] = raw.split('?');
    return {
      view,
      params: Object.fromEntries(new URLSearchParams(query)),
    };
  },

  syncLocation(view, params = {}, { replace = false } = {}) {
    const query = new URLSearchParams(params).toString();
    const next = `#${view}${query ? `?${query}` : ''}`;
    if (window.location.hash === next) return;
    const method = replace ? 'replaceState' : 'pushState';
    window.history[method]({ view, params }, '', next);
  },

  showAuthPage(page) {
    document.querySelectorAll('.auth-page, .page').forEach(p => p.classList.remove('active'));
    document.getElementById(`page-${page}`).classList.add('active');
  },

  enterApp(role) {
    document.querySelectorAll('.auth-page, .page').forEach(p => p.classList.remove('active'));
    document.getElementById('page-app').classList.add('active');
    App.state.role = role;
    App.buildShell();
    const location = this.readLocation();
    const defaultView = typeof SettingsView !== 'undefined'
      ? SettingsView.preferences().landingView
      : 'dashboard';
    this.navigate(location.view || defaultView, location.view ? location.params : {});
  },

  navigate(view, params = {}, options = {}) {
    const role = App?.state?.role;
    const knownRoute = Object.values(this.roleAccess).some(routes => routes.has(view));
    if (knownRoute && role && this.roleAccess[role] && !this.roleAccess[role].has(view)) {
      Utils.log('warn', 'router.forbidden_route', { view, role });
      Utils.toast('Cette action n’est pas disponible pour votre rôle.', 'error');
      this.navigate('dashboard', {}, { replace: true });
      return;
    }
    this.current = view;
    this.currentParams = params || {};
    if (!options.silent) this.syncLocation(view, this.currentParams, options);
    // Hide all views
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    // Update sidebar
    document.querySelectorAll('.sidebar-item').forEach(i => i.classList.remove('active'));
    const active = document.querySelector(`.sidebar-item[data-view="${view}"]`);
    if (active) active.classList.add('active');

    // Render & show
    switch(view) {
      case 'dashboard':     DashboardView.render();   this.showView('dashboard'); break;
      case 'marketplace':   MarketplaceView.render(this.currentParams); this.showView('marketplace'); break;
      case 'capacity':      CapacityView.render(this.currentParams);    this.showView('capacity'); break;
      case 'expertise':     ExpertiseView.render(this.currentParams);   this.showView('expertise'); break;
      case 'orders':        OrdersView.render();      this.showView('orders'); break;
      case 'invoices':      InvoicesView.render();    this.showView('invoices'); break;
      case 'listings':      ListingsView.render();    this.showView('listings'); break;
      case 'post-listing':  PostForms.renderPostListing();  this.showView('post-listing'); break;
      case 'post-capacity': PostForms.renderPostCapacity(); this.showView('post-capacity'); break;
      case 'post-need':     PostForms.renderPostNeed();     this.showView('post-need'); break;
      case 'post-expert':   PostForms.renderPostExpert();   this.showView('post-expert'); break;
      case 'post-mission':  PostForms.renderPostMission();  this.showView('post-mission'); break;
      case 'messages':      MessagesView.render();    this.showView('messages'); break;
      case 'workflow':      WorkflowView.render(this.currentParams); this.showView('workflow'); break;
      case 'commercial':    CommercialView.render(this.currentParams); this.showView('commercial'); break;
      case 'notifications': NotificationsView.render(); this.showView('notifications'); break;
      case 'settings':      SettingsView.render(); this.showView('settings'); break;
      case 'payment-success': PaymentView.renderSuccess(); this.showView('payment-success'); break;
      case 'payment-cancel': PaymentView.renderCancel(); this.showView('payment-cancel'); break;
      default:
        Utils.log('warn', 'router.unknown_route', { view });
        Utils.toast('Cette page n’est pas disponible. Retour au tableau de bord.', 'error');
        this.navigate('dashboard', {}, { replace: true });
    }
  },

  restoreFromLocation() {
    const location = this.readLocation();
    if (location.view && document.getElementById('page-app')?.classList.contains('active')) {
      this.navigate(location.view, location.params, { silent: true });
    }
  },

  showView(id) {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById(`view-${id}`)?.classList.add('active');
  }
};

window.addEventListener('popstate', () => Router.restoreFromLocation());
window.addEventListener('hashchange', () => Router.restoreFromLocation());
