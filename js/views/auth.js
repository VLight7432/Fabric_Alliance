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
        <div class="nav-logo auth-logo-spaced">
          <div class="nav-logo-icon">IF</div>
          <span class="nav-logo-name">Fabric'alliance</span>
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
            <input class="form-control" id="login-email" type="email" value="demo@fabricalliance.fr" placeholder="vous@entreprise.com">
          </div>
          <div class="form-group">
            <label>Mot de passe</label>
            <input class="form-control" id="login-pwd" type="password" value="demo1234" placeholder="••••••••">
          </div>
          <div class="role-toggle">
            <div class="role-btn selected" id="role-buyer" data-auth-action="select-role" data-role="buyer" role="button" tabindex="0">
              <div class="role-icon">A</div>
              <div class="role-name">Acheteur</div>
              <div class="role-desc">Je source & commande</div>
            </div>
            <div class="role-btn" id="role-supplier" data-auth-action="select-role" data-role="supplier" role="button" tabindex="0">
              <div class="role-icon">F</div>
              <div class="role-name">Fournisseur</div>
              <div class="role-desc">Je vends & produis</div>
            </div>
            <div class="role-btn" id="role-expert" data-auth-action="select-role" data-role="expert" role="button" tabindex="0">
              <div class="role-icon">E</div>
              <div class="role-name">Expert</div>
              <div class="role-desc">J’accompagne les industriels</div>
            </div>
          </div>
          <button class="btn btn-primary btn-full btn-lg" data-auth-action="login">Se connecter →</button>
          <button class="btn btn-ghost btn-full auth-secondary-action" data-auth-action="fill-test">Utiliser identifiants test</button>
          <button class="btn btn-ghost btn-full auth-secondary-action" data-auth-action="demo">Ouvrir la démo sans connexion</button>
          <div class="auth-switch">Pas encore de compte ? <a href="#register" data-auth-action="show-register">Créer un compte</a></div>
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
        <div class="nav-logo auth-logo-spaced">
          <div class="nav-logo-icon">IF</div>
          <span class="nav-logo-name">Fabric'alliance</span>
        </div>
        <div class="tagline">Rejoignez le réseau<br>industriel <span>de demain.</span></div>
        <div class="sub">Marketplace B2B · Capacités de production · Expertise technique. Tout le réseau industriel français en un seul endroit.</div>
        <div class="register-benefits">
          <div class="register-benefit"><span class="register-benefit-mark">✓</span> Inscription gratuite en 2 minutes</div>
          <div class="register-benefit"><span class="register-benefit-mark">✓</span> Paiements sécurisés via Stripe</div>
          <div class="register-benefit"><span class="register-benefit-mark">✓</span> Accès à 3 modules dès l'inscription</div>
        </div>
      </div>
      <div class="auth-right">
        <div class="auth-card">
          <h2>Créer un compte</h2>
          <div class="auth-sub">Choisissez votre profil principal</div>
          <div class="role-toggle">
            <div class="role-btn selected" id="reg-buyer" data-auth-action="select-register-role" data-role="buyer" role="button" tabindex="0">
              <div class="role-icon">A</div><div class="role-name">Acheteur</div><div class="role-desc">Je source des pièces</div>
            </div>
            <div class="role-btn" id="reg-supplier" data-auth-action="select-register-role" data-role="supplier" role="button" tabindex="0">
              <div class="role-icon">F</div><div class="role-name">Fournisseur</div><div class="role-desc">Je vends / produis</div>
            </div>
            <div class="role-btn" id="reg-expert" data-auth-action="select-register-role" data-role="expert" role="button" tabindex="0">
              <div class="role-icon">E</div><div class="role-name">Expert</div><div class="role-desc">J’accompagne les industriels</div>
            </div>
          </div>
          <div class="form-grid-2">
            <div class="form-group"><label>Prénom</label><input class="form-control" placeholder="Jean"></div>
            <div class="form-group"><label>Nom</label><input class="form-control" placeholder="Martin"></div>
          </div>
          <div class="form-group"><label>Entreprise</label><input class="form-control" placeholder="Acier du Nord SAS"></div>
          <div class="form-group"><label>Email professionnel</label><input class="form-control" type="email" placeholder="jean@entreprise.com"></div>
          <div class="form-group"><label>Mot de passe</label><input class="form-control" type="password" placeholder="Min. 8 caractères"></div>
          <button class="btn btn-primary btn-full" data-auth-action="register">Créer mon compte →</button>
          <div class="auth-switch">Déjà un compte ? <a href="#login" data-auth-action="show-login">Se connecter</a></div>
        </div>
      </div>
    `;
  },

  selectRole(r) {
    App.state.role = r;
    ['buyer','supplier','expert'].forEach(x =>
      document.getElementById(`role-${x}`).classList.toggle('selected', x === r)
    );
  },

  selectRegRole(r) {
    App.state.regRole = r;
    ['buyer','supplier','expert'].forEach(x =>
      document.getElementById(`reg-${x}`).classList.toggle('selected', x === r)
    );
  },

  fillTestCredentials() {
    const emailEl = document.getElementById('login-email');
    const pwdEl = document.getElementById('login-pwd');
    if (emailEl) emailEl.value = window.ENV?.TEST_LOGIN_EMAIL || 'demo@fabricalliance.fr';
    if (pwdEl) pwdEl.value = window.ENV?.TEST_LOGIN_PASSWORD || 'demo1234';
    Utils.toast('Identifiants test appliqués');
  },

  enterDemo() {
    App.state.demoMode = true;
    Router.enterApp('buyer');
    Utils.toast('Mode démonstration activé');
  },

  doLogin: async function () {
    const emailEl = document.getElementById('login-email');
    const pwdEl   = document.getElementById('login-pwd');
    const email   = emailEl?.value.trim();
    const password = pwdEl?.value || '';

    if (!email || !password) {
      Utils.toast('Email et mot de passe requis');
      return;
    }

    try {
      await Auth.signIn(email, password);
      App.state.demoMode = false;
      const role = App.state.role || 'buyer';
      Router.enterApp(role);
      Utils.toast('Connexion réussie — Bienvenue !');
    } catch (err) {
      Utils.log('error', 'auth.login_view', { message: err?.message || String(err) });
      Utils.toast('Connexion impossible : ' + (err.message || 'vérifiez vos identifiants'));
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
      Utils.toast('Email et mot de passe requis');
      return;
    }

    try {
      const role = App.state.regRole || 'buyer';

      await Auth.signUp(email, password, {
        firstName,
        lastName,
        company,
        role,
      });

      App.state.demoMode = false;
      App.state.role = role;
      Router.enterApp(role);
      Utils.toast('Compte créé avec succès !');
    } catch (err) {
      Utils.log('error', 'auth.register_view', { message: err?.message || String(err) });
      Utils.toast('Inscription impossible : ' + (err.message || 'veuillez réessayer'));
    }
  },
};
