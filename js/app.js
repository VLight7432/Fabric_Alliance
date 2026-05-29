// js/app.js — App bootstrap & shell builder

const App = {
  state: {
    role: 'buyer',
    regRole: 'buyer',
    currentListing: null,
    qty: 1,
  },

  init() {
    AuthView.init();
  },

  buildShell() {
    this.buildTopNav();
    this.buildSidebar();
  },

  buildTopNav() {
    const isSup = this.state.role === 'supplier';
    document.getElementById('topnav').innerHTML = `
      <div style="display:flex;align-items:center;gap:20px">
        <div class="nav-logo" onclick="Router.navigate('dashboard')">
          <div class="nav-logo-icon">⚙️</div>
          <span class="nav-logo-name">IndustrialFlex</span>
          <span class="nav-logo-badge">MVP</span>
        </div>
      </div>
      <div class="nav-right">
        <div class="nav-notif" onclick="Utils.toast('🔔 2 nouvelles notifications')">
          🔔<span class="badge">2</span>
        </div>
        <div class="nav-role-badge">${isSup ? 'FOURNISSEUR' : 'ACHETEUR'}</div>
        <div class="nav-avatar" onclick="Utils.toast('👤 Mon profil')">${isSup ? 'F' : 'A'}</div>
        <div style="font-size:12px;color:var(--text3);cursor:pointer;padding:4px 8px;border-radius:4px;transition:color .15s" 
             onmouseover="this.style.color='var(--red)'" onmouseout="this.style.color='var(--text3)'"
             onclick="Router.showAuthPage('login')">Déco</div>
      </div>
    `;
  },

  buildSidebar() {
    const isSup = this.state.role === 'supplier';
    document.getElementById('sidebar').innerHTML = `
      <div class="sidebar-section">
        <div class="sidebar-section-label">Principal</div>
        <button class="sidebar-item" data-view="dashboard" onclick="Router.navigate('dashboard')">
          <span class="icon">🏠</span> Tableau de bord
        </button>
        <button class="sidebar-item" data-view="marketplace" onclick="Router.navigate('marketplace')">
          <span class="icon">🛒</span> Marketplace
          <span class="sidebar-count">${DB.listings.length}</span>
        </button>
      </div>

      <div class="sidebar-divider"></div>

      <div class="sidebar-section">
        <div class="sidebar-section-label">Production</div>
        <button class="sidebar-item" data-view="capacity" onclick="Router.navigate('capacity')">
          <span class="icon">⚙️</span> Capacités
          <span class="sidebar-count" style="color:var(--teal)">${DB.capacities.length}</span>
        </button>
        ${isSup ? `
        <button class="sidebar-item" data-view="post-capacity" onclick="Router.navigate('post-capacity')">
          <span class="icon">➕</span> Publier capacité
        </button>` : `
        <button class="sidebar-item" data-view="post-need" onclick="Router.navigate('post-need')">
          <span class="icon">📋</span> Mon besoin
        </button>`}
      </div>

      <div class="sidebar-divider"></div>

      <div class="sidebar-section">
        <div class="sidebar-section-label">Expertise</div>
        <button class="sidebar-item" data-view="expertise" onclick="Router.navigate('expertise')">
          <span class="icon">🔬</span> Experts
          <span class="sidebar-count" style="color:var(--purple)">${DB.experts.length}</span>
        </button>
        ${isSup ? `
        <button class="sidebar-item" data-view="post-expert" onclick="Router.navigate('post-expert')">
          <span class="icon">➕</span> Mon profil expert
        </button>` : ''}
      </div>

      <div class="sidebar-divider"></div>

      <div class="sidebar-section">
        <div class="sidebar-section-label">Mon espace</div>
        ${isSup ? `
        <button class="sidebar-item" data-view="listings" onclick="Router.navigate('listings')">
          <span class="icon">📦</span> Mes annonces
        </button>` : `
        <button class="sidebar-item" data-view="orders" onclick="Router.navigate('orders')">
          <span class="icon">📦</span> Mes commandes
          <span class="sidebar-count">${DB.orders.length}</span>
        </button>`}
        <button class="sidebar-item" data-view="messages" onclick="Router.navigate('messages')">
          <span class="icon">💬</span> Messages
          <span class="sidebar-count" style="color:var(--orange)">2</span>
        </button>
      </div>

      <div class="sidebar-bottom">
        <button class="sidebar-item" style="color:var(--text3)" onclick="Utils.toast('⚙️ Paramètres')">
          <span class="icon">⚙️</span> Paramètres
        </button>
      </div>
    `;
  }
};

// Bootstrap
document.addEventListener('DOMContentLoaded', () => App.init());
