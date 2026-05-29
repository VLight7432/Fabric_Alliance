// js/router.js — Navigation & view management

const Router = {
  current: null,

  showAuthPage(page) {
    document.querySelectorAll('.auth-page, .page').forEach(p => p.classList.remove('active'));
    document.getElementById(`page-${page}`).classList.add('active');
  },

  enterApp(role) {
    document.querySelectorAll('.auth-page, .page').forEach(p => p.classList.remove('active'));
    document.getElementById('page-app').classList.add('active');
    App.state.role = role;
    App.buildShell();
    this.navigate('dashboard');
  },

  navigate(view) {
    this.current = view;
    // Hide all views
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    // Update sidebar
    document.querySelectorAll('.sidebar-item').forEach(i => i.classList.remove('active'));
    const active = document.querySelector(`.sidebar-item[data-view="${view}"]`);
    if (active) active.classList.add('active');

    // Render & show
    switch(view) {
      case 'dashboard':     DashboardView.render();   this.showView('dashboard'); break;
      case 'marketplace':   MarketplaceView.render(); this.showView('marketplace'); break;
      case 'capacity':      CapacityView.render();    this.showView('capacity'); break;
      case 'expertise':     ExpertiseView.render();   this.showView('expertise'); break;
      case 'orders':        OrdersView.render();      this.showView('orders'); break;
      case 'listings':      ListingsView.render();    this.showView('listings'); break;
      case 'post-listing':  PostForms.renderPostListing();  this.showView('post-listing'); break;
      case 'post-capacity': PostForms.renderPostCapacity(); this.showView('post-capacity'); break;
      case 'post-need':     PostForms.renderPostNeed();     this.showView('post-need'); break;
      case 'post-expert':   PostForms.renderPostExpert();   this.showView('post-expert'); break;
      case 'messages':      MessagesView.render();    this.showView('messages'); break;
    }
  },

  showView(id) {
    document.getElementById(`view-${id}`)?.classList.add('active');
  }
};
