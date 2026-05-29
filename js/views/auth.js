// js/views/auth.js
// Mise à jour : utiliser Supabase Auth pour le signup/login au lieu du faux MVP

const AuthView = {
  init() {
    this.renderLogin();
    this.renderRegister();
  },

  renderLogin() {
    document.getElementById('page-login').innerHTML = `
      <div class="auth-bg"></div>
      <div class="auth-grid"></div>
      <div class="auth-left">
        <div class="nav-logo" style="margin-bottom:48px">
          <div class="nav-logo-icon">⚙️</div>
          <span class="nav-logo-name">IndustrialFlex</span>
          <span class="nav-logo-badge">MVP</span>
        </div>
        <div class="tagline">La marketplace B2B<br>de l'<span>industrie française.</span></div>
        <div class="sub">Connectez capacités de production, composants industriels et expertise technique. Transactions certifiées, commission transparente à 17%.</div>
        <div class="auth-stats">
          <div><div class="auth-stat-val">8,4M€</div><div class="auth-stat-lbl">GMV objectif N+2</div></div>
          <div><div class="auth-stat-val">2 847</div><div class="auth-stat-lbl">Clients actifs</div></div>
          <div><div class="auth-stat-val">3</div><div class="auth-stat-lbl">Modules actifs</div></div>
        </div>
      </div>
      <div class="auth-right">
        <div class="auth-card">
          <h2>Connexion</h2>
          <div class="auth-sub">Accédez à votre espace industriel</div>
          <div class="form-group">
            <label>Email professionnel</label>
            <input class="form-control" id="login-email" type="email" value="demo@industrialflex.fr" placeholder="vous@entreprise.com">
          </div>
          <div class="form-group">
            <label>Mot de passe</label>
            <input class="form-control" id="login-pwd" type="password" value="demo1234" placeholder="••••••••">
          </div>
          <div class="role-toggle">
            <div class="role-btn selected" id="role-buyer" onclick="AuthView.selectRole('buyer')">
              <div class="role-icon">🏭</div>
              <div class="role-name">Acheteur</div>
              <div class="role-desc">Je source & commande</div>
            </div>
            <div class="role-btn" id="role-supplier" onclick="AuthView.selectRole('supplier')">
              <div class="role-icon">🔧</div>
              <div class="role-name">Fournisseur</div>
              <div class="role-desc">Je vends & produis</div>
            </div>
          </div>
          <button class="btn btn-primary btn-full btn-lg" onclick="AuthView.doLogin()">Se connecter →</button>
          <button class="btn btn-ghost btn-full" style="margin-top:10px" onclick="AuthView.fillTestCredentials()">Utiliser identifiants test</button>
          <div class="auth-switch">Pas encore de compte ? <a onclick="Router.showAuthPage('register')">Créer un compte</a></div>
          <div class="demo-hint">DÉMO — identifiants pré-remplis</div>
        </div>
      </div>
    `;
    App.state.role = 'buyer';
  },

  renderRegister() {
    document.getElementById('page-register').innerHTML = `
      <div class="auth-bg"></div>
      <div class="auth-grid"></div>
      <div class="auth-left">
        <div class="nav-logo" style="margin-bottom:48px">
          <div class="nav-logo-icon">⚙️</div>
          <span class="nav-logo-name">IndustrialFlex</span>
        </div>
        <div class="tagline">Rejoignez le réseau<br>industriel <span>de demain.</span></div>
        <div class="sub">Marketplace B2B · Capacités de production · Expertise technique. Tout le réseau industriel français en un seul endroit.</div>
        <div style="display:flex;flex-direction:column;gap:12px;margin-top:28px">
          <div style="display:flex;align-items:center;gap:12px;font-size:13px;color:var(--text2)"><span style="color:var(--green);font-size:16px">✓</span> Inscription gratuite en 2 minutes</div>
          <div style="display:flex;align-items:center;gap:12px;font-size:13px;color:var(--text2)"><span style="color:var(--green);font-size:16px">✓</span> Paiements sécurisés via Stripe</div>
          <div style="display:flex;align-items:center;gap:12px;font-size:13px;color:var(--text2)"><span style="color:var(--green);font-size:16px">✓</span> Accès à 3 modules dès l'inscription</div>
        </div>
      </div>
      <div class="auth-right">
        <div class="auth-card">
          <h2>Créer un compte</h2>
          <div class="auth-sub">Choisissez votre profil principal</div>
          <div class="role-toggle">
            <div class="role-btn selected" id="reg-buyer" onclick="AuthView.selectRegRole('buyer')">
              <div class="role-icon">🏭</div><div class="role-name">Acheteur</div><div class="role-desc">Je source des pièces</div>
            </div>
            <div class="role-btn" id="reg-supplier" onclick="AuthView.selectRegRole('supplier')">
              <div class="role-icon">🔧</div><div class="role-name">Fournisseur</div><div class="role-desc">Je vends / produis</div>
            </div>
          </div>
          <div class="form-grid-2">
            <div class="form-group"><label>Prénom</label><input class="form-control" placeholder="Jean"></div>
            <div class="form-group"><label>Nom</label><input class="form-control" placeholder="Martin"></div>
          </div>
          <div class="form-group"><label>Entreprise</label><input class="form-control" placeholder="Acier du Nord SAS"></div>
          <div class="form-group"><label>Email professionnel</label><input class="form-control" type="email" placeholder="jean@entreprise.com"></div>
          <div class="form-group"><label>Mot de passe</label><input class="form-control" type="password" placeholder="Min. 8 caractères"></div>
          <button class="btn btn-primary btn-full" onclick="AuthView.doRegister()">Créer mon compte →</button>
          <div class="auth-switch">Déjà un compte ? <a onclick="Router.showAuthPage('login')">Se connecter</a></div>
        </div>
      </div>
    `;
  },

  selectRole(r) {
    App.state.role = r;
    ['buyer','supplier'].forEach(x =>
      document.getElementById(`role-${x}`).classList.toggle('selected', x === r)
    );
  },

  selectRegRole(r) {
    App.state.regRole = r;
    ['buyer','supplier'].forEach(x =>
      document.getElementById(`reg-${x}`).classList.toggle('selected', x === r)
    );
  },

  fillTestCredentials() {
    const emailEl = document.getElementById('login-email');
    const pwdEl = document.getElementById('login-pwd');
    if (emailEl) emailEl.value = window.ENV?.TEST_LOGIN_EMAIL || 'demo@industrialflex.fr';
    if (pwdEl) pwdEl.value = window.ENV?.TEST_LOGIN_PASSWORD || 'demo1234';
    Utils.toast('Identifiants test appliqués');
  },


  doLogin: async function () {
    const emailEl = document.getElementById('login-email');
    const pwdEl   = document.getElementById('login-pwd');
    const email   = emailEl?.value.trim();
    const password = pwdEl?.value || '';

    if (!email || !password) {
      Utils.toast('❗ Email et mot de passe requis');
      return;
    }

    try {
      await Auth.signIn(email, password);
      const role = App.state.role || 'buyer';
      Router.enterApp(role);
      Utils.toast('🏭 Connexion réussie — Bienvenue !');
    } catch (err) {
      console.error('Erreur login', err);
      Utils.toast('❌ Connexion impossible : ' + (err.message || 'vérifiez vos identifiants'));
    }
  },

  doRegister: async function () {
    const container = document.getElementById('page-register');
    if (!container) return;

    const inputs = container.querySelectorAll('.form-control');
    const [firstNameEl, lastNameEl, companyEl, emailEl, pwdEl] = inputs;

    const firstName = firstNameEl?.value.trim();
    const lastName  = lastNameEl?.value.trim();
    const company   = companyEl?.value.trim();
    const email     = emailEl?.value.trim();
    const password  = pwdEl?.value || '';

    if (!email || !password) {
      Utils.toast('❗ Email et mot de passe requis');
      return;
    }

    try {
      const role = App.state.regRole || 'buyer';

      await Auth.signUp(email, password, role, {
        firstName,
        lastName,
        company,
      });

      App.state.role = role;
      Router.enterApp(role);
      Utils.toast('🎉 Compte créé avec succès !');
    } catch (err) {
      console.error('Erreur inscription', err);
      Utils.toast('❌ Inscription impossible : ' + (err.message || 'veuillez réessayer'));
    }
  },
};
