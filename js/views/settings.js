// js/views/settings.js — Profil et préférences utilisateur

const SettingsView = {
  storageKey: 'industrialflex.user-preferences.v1',
  profileKey: 'industrialflex.user-profile.v1',
  defaults: {
    density: 'comfortable',
    landingView: 'dashboard',
    emailNotifications: true,
    deadlineNotifications: true,
    weeklyDigest: false,
    activeFrameworks: ['iso9001', 'iso20400', 'iso19011', 'iso27001', 'rgpd'],
  },

  preferences() {
    const raw = window.localStorage.getItem(this.storageKey);
    if (!raw) return { ...this.defaults };
    try {
      const parsed = JSON.parse(raw);
      const merged = { ...this.defaults, ...parsed };
      if (!Array.isArray(merged.activeFrameworks)) merged.activeFrameworks = [...this.defaults.activeFrameworks];
      return merged;
    } catch (error) {
      Utils.log('error', 'settings.preferences_parse', { message: error?.message || String(error) });
      return { ...this.defaults };
    }
  },

  profile(account) {
    const raw = window.localStorage.getItem(this.profileKey);
    if (!raw) return account;
    try {
      return { ...account, ...JSON.parse(raw) };
    } catch (error) {
      Utils.log('error', 'settings.profile_parse', { message: error?.message || String(error) });
      return account;
    }
  },

  persist(preferences) {
    window.localStorage.setItem(this.storageKey, JSON.stringify(preferences));
    this.applyDensity(preferences.density);
  },

  applyDensity(density) {
    document.body.dataset.uiDensity = density;
  },

  render() {
    DemoStore.initialize();
    const account = this.profile(DemoStore.account());
    const preferences = this.preferences();
    this.applyDensity(preferences.density);
    const roleLabel = App.roleLabel();

    document.getElementById('view-settings').innerHTML = `
      <div class="inner settings-page">
        <div class="page-header">
          <div class="page-header-left">
            <span class="label-mono">CONFIGURATION UTILISATEUR</span>
            <h1>Paramètres</h1>
            <p>Adaptez votre espace de travail et vos alertes opérationnelles.</p>
          </div>
          <span class="badge badge-gray">${roleLabel}</span>
        </div>

        <div class="settings-grid">
          <section class="panel settings-card">
            <div class="panel-title">Profil utilisateur</div>
            <p class="settings-help">Ces informations structurent votre identité dans les échanges et les dossiers.</p>
            <label class="form-row">
              <span class="form-label">Nom affiché</span>
              <input class="input" data-settings-field="name" value="${Utils.safeAttr(account.name || '')}" autocomplete="name">
            </label>
            <label class="form-row">
              <span class="form-label">Entreprise</span>
              <input class="input" data-settings-field="company" value="${Utils.safeAttr(account.company || '')}" autocomplete="organization">
            </label>
            <label class="form-row">
              <span class="form-label">Adresse e-mail</span>
              <input class="input" data-settings-field="email" type="email" value="${Utils.safeAttr(account.email || '')}" autocomplete="email">
            </label>
            <button class="btn btn-primary" data-settings-action="save-profile">Enregistrer le profil</button>
            <button class="btn btn-ghost" data-settings-action="export-data">Exporter mes données</button>
            <button class="btn btn-danger" data-settings-action="delete-account">Supprimer mon compte</button>
          </section>

          <section class="panel settings-card settings-frameworks">
            <div class="panel-title">Référentiels du parcours métier</div>
            <p class="settings-help">Sélectionnez les cadres utilisés pour qualifier les fournisseurs, comparer les candidats et suivre les preuves. Il s’agit d’un alignement opérationnel, pas d’une certification.</p>
            ${QualityFrameworks.definitions.map(framework => this.frameworkCheckbox(framework, preferences.activeFrameworks)).join('')}
          </section>

          <section class="panel settings-card">
            <div class="panel-title">Préférences d’affichage</div>
            <p class="settings-help">Ces préférences sont conservées sur cet appareil.</p>
            <label class="form-row">
              <span class="form-label">Densité des écrans</span>
              <select class="input" data-settings-preference="density">
                <option value="comfortable" ${preferences.density === 'comfortable' ? 'selected' : ''}>Confortable</option>
                <option value="compact" ${preferences.density === 'compact' ? 'selected' : ''}>Compacte</option>
              </select>
            </label>
            <label class="form-row">
              <span class="form-label">Page ouverte au démarrage</span>
              <select class="input" data-settings-preference="landingView">
                <option value="dashboard" ${preferences.landingView === 'dashboard' ? 'selected' : ''}>Tableau de bord</option>
                <option value="orders" ${preferences.landingView === 'orders' ? 'selected' : ''}>Commandes</option>
                <option value="workflow" ${preferences.landingView === 'workflow' ? 'selected' : ''}>Dossier industriel</option>
                <option value="messages" ${preferences.landingView === 'messages' ? 'selected' : ''}>Messages</option>
              </select>
            </label>
          </section>

          <section class="panel settings-card">
            <div class="panel-title">Notifications</div>
            <p class="settings-help">Recevez uniquement les alertes utiles à vos prochaines décisions.</p>
            ${this.checkbox('emailNotifications', 'Notifications e-mail', 'Messages, décisions et changements importants.', preferences.emailNotifications)}
            ${this.checkbox('deadlineNotifications', 'Échéances opérationnelles', 'Retards, contrôles qualité et validations attendues.', preferences.deadlineNotifications)}
            ${this.checkbox('weeklyDigest', 'Synthèse hebdomadaire', 'Un résumé des dossiers et actions en attente.', preferences.weeklyDigest)}
          </section>

          <section class="panel settings-card settings-danger">
            <div class="panel-title">Réinitialisation</div>
            <p class="settings-help">Restaure uniquement les préférences locales par défaut. Les dossiers et données métier ne sont pas supprimés.</p>
            <button class="btn btn-ghost" data-settings-action="reset">Réinitialiser mes préférences</button>
          </section>

          <section class="panel settings-card" id="commercial-rules-panel" hidden>
            <div class="panel-title">Gouvernance des règles commerciales</div>
            <p class="settings-help">Lecture seule des versions actives appliquées côté serveur. Toute modification doit passer par une migration versionnée.</p>
            <div data-commercial-rules-content class="settings-help">Chargement des règles…</div>
          </section>

          <section class="panel settings-card" id="machine-connectors-panel" hidden>
            <div class="panel-title">Connecteurs de disponibilité machines</div>
            <p class="settings-help">Créez un accès API pour synchroniser les disponibilités depuis votre ERP, MES ou passerelle locale. Le jeton est affiché une seule fois.</p>
            <div class="settings-inline-form">
              <input class="input" data-connector-field="name" placeholder="Nom du connecteur" maxlength="120">
              <select class="input" data-connector-field="type">
                <option value="api">API générique</option>
                <option value="erp">ERP</option>
                <option value="crm">CRM</option>
                <option value="mes">MES</option>
                <option value="opc_ua">OPC-UA via passerelle</option>
                <option value="mqtt">MQTT via passerelle</option>
              </select>
              <button class="btn btn-primary" data-settings-action="create-machine-connector">Créer un connecteur</button>
            </div>
            <div data-machine-connectors-content class="settings-help">Chargement…</div>
          </section>
        </div>
      </div>`;
    this.loadCommercialRules(account);
    this.loadMachineConnectors(account);
  },

  async loadMachineConnectors(account) {
    const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
    const isSupplier = account?.role === 'supplier' || session?.user?.app_metadata?.role === 'supplier';
    const panel = document.getElementById('machine-connectors-panel');
    const content = panel?.querySelector('[data-machine-connectors-content]');
    if (!isSupplier || !panel || !content || typeof API === 'undefined') return;
    panel.hidden = false;
    try {
      const connectors = await API.getMachineConnectors();
      content.innerHTML = connectors.length ? connectors.map(connector => `
        <div class="settings-connector-row">
          <span><strong>${Utils.safeText(connector.name)}</strong> · ${Utils.safeText(connector.connector_type)} · ${Utils.safeText(connector.status)}</span>
          <small>Dernière synchronisation : ${connector.last_seen_at ? Utils.safeText(new Date(connector.last_seen_at).toLocaleString('fr-FR')) : 'jamais'}</small>
          ${connector.status === 'active' ? `<button class="btn btn-ghost" data-settings-action="revoke-machine-connector" data-connector-id="${Utils.safeAttr(connector.id)}">Révoquer</button>` : ''}
        </div>`).join('') : 'Aucun connecteur configuré.';
    } catch (error) {
      Utils.log('error', 'settings.machine_connectors', { message: error?.message || String(error) });
      content.textContent = 'Les connecteurs ne sont pas disponibles.';
    }
  },

  async createMachineConnector() {
    const name = document.querySelector('[data-connector-field="name"]')?.value.trim();
    const connectorType = document.querySelector('[data-connector-field="type"]')?.value || 'api';
    if (!name) return Utils.toast('Indiquez un nom de connecteur.', 'error');
    try {
      const result = await API.createMachineConnector({ name, connectorType });
      window.prompt('Copiez ce jeton maintenant. Il ne sera plus affiché.', result.token);
      Utils.toast('Connecteur créé.');
      this.loadMachineConnectors(DemoStore.account());
    } catch (error) {
      Utils.log('error', 'settings.machine_connector_create', { message: error?.message || String(error) });
      Utils.toast('La création du connecteur a échoué.', 'error');
    }
  },

  async revokeMachineConnector(id) {
    if (!id || !window.confirm('Révoquer ce connecteur ? Les synchronisations seront refusées.')) return;
    try {
      await API.revokeMachineConnector(id);
      Utils.toast('Connecteur révoqué.');
      this.loadMachineConnectors(DemoStore.account());
    } catch (error) {
      Utils.log('error', 'settings.machine_connector_revoke', { message: error?.message || String(error) });
      Utils.toast('La révocation a échoué.', 'error');
    }
  },

  async loadCommercialRules(account) {
    const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
    const isAdmin = account?.role === 'admin' || session?.user?.app_metadata?.role === 'admin';
    if (!isAdmin || typeof API === 'undefined') return;
    const panel = document.getElementById('commercial-rules-panel');
    const content = panel?.querySelector('[data-commercial-rules-content]');
    if (!panel || !content) return;
    try {
      const rules = await API.getCommercialRules();
      panel.hidden = false;
      content.innerHTML = `
        <strong>TVA par pays</strong>
        <ul>${rules.taxRules.map(rule => `<li>${Utils.safeText(rule.country_code)} · ${Utils.safeText(String(rule.standard_rate))}% · v${Utils.safeText(rule.rule_version)}</li>`).join('')}</ul>
        <strong>Pénalités</strong>
        <ul>${rules.penaltyPolicies.map(policy => `<li>${Utils.safeText(policy.code)} · ${Utils.safeText(policy.status)} · ${Utils.safeText(String(Number(policy.daily_rate) * 100))}%/jour · plafond ${Utils.safeText(String(Number(policy.cap_rate) * 100))}%</li>`).join('')}</ul>`;
    } catch (error) {
      Utils.log('error', 'settings.commercial_rules', { message: error?.message || String(error) });
      content.textContent = 'Les règles commerciales ne sont pas disponibles.';
    }
  },

  checkbox(key, label, description, checked) {
    return `<label class="settings-toggle">
      <span><strong>${label}</strong><small>${description}</small></span>
      <input type="checkbox" data-settings-preference="${key}" ${checked ? 'checked' : ''}>
    </label>`;
  },

  frameworkCheckbox(framework, activeFrameworks) {
    const checked = activeFrameworks.includes(framework.id);
    return `<label class="settings-toggle">
      <span><strong>${framework.label} · ${framework.short}</strong><small>${framework.purpose}</small></span>
      <input type="checkbox" data-settings-preference="activeFrameworks" data-framework-id="${framework.id}" ${checked ? 'checked' : ''}>
    </label>`;
  },

  updatePreference(key, value) {
    const preferences = this.preferences();
    if (key === 'activeFrameworks') {
      const current = new Set(preferences.activeFrameworks);
      if (value.checked) current.add(value.id);
      else current.delete(value.id);
      preferences[key] = [...current];
    } else {
      preferences[key] = value;
    }
    this.persist(preferences);
    Utils.toast('Préférence enregistrée.');
  },

  async saveProfile() {
    const account = DemoStore.account();
    const profile = {};
    const fields = document.querySelectorAll('[data-settings-field]');
    fields.forEach(field => {
      profile[field.dataset.settingsField] = field.value.trim();
      account[field.dataset.settingsField] = profile[field.dataset.settingsField];
    });
    try {
      const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
      if (session && typeof SupabaseConfig !== 'undefined' && SupabaseConfig.isConfigured() && typeof API !== 'undefined') {
        const parts = String(profile.name || '').split(/\s+/).filter(Boolean);
        const remote = await API.updateProfile({
          firstName: parts.shift() || '',
          lastName: parts.join(' '),
          company: profile.company,
        });
        account.name = [remote.first_name, remote.last_name].filter(Boolean).join(' ') || profile.name;
        account.company = remote.company || profile.company;
        profile.remote = true;
      }
      window.localStorage.setItem(this.profileKey, JSON.stringify(profile));
      App.buildTopNav();
      Utils.toast(profile.remote ? 'Profil enregistré et synchronisé.' : 'Profil enregistré.');
    } catch (error) {
      Utils.log('error', 'settings.profile_sync', { message: error?.message || String(error) });
      Utils.toast('Le profil local a été conservé, mais la synchronisation a échoué.', 'error');
    }
  },

  async exportData() {
    try {
      if (typeof API === 'undefined' || typeof Auth === 'undefined' || !(await Auth.getSession())) {
        throw new Error('Une session Supabase est requise.');
      }
      const payload = await API.exportMyData();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `industrialflex-donnees-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      Utils.toast('Export de vos données téléchargé.');
    } catch (error) {
      Utils.log('error', 'settings.gdpr_export', { message: error?.message || String(error) });
      Utils.toast('L’export de vos données a échoué.', 'error');
    }
  },

  async deleteAccount() {
    const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
    if (!session?.user?.email || typeof API === 'undefined') {
      Utils.toast('Une session Supabase est requise pour supprimer le compte.', 'error');
      return;
    }
    const confirmation = window.prompt(`Pour confirmer, saisissez ${session.user.email}`);
    if (confirmation === null) return;
    if (confirmation !== session.user.email) {
      Utils.toast('Confirmation incorrecte.', 'error');
      return;
    }
    if (!window.confirm('Cette suppression est irréversible. Continuer ?')) return;

    try {
      await API.deleteAccount(confirmation);
      window.localStorage.removeItem(this.storageKey);
      window.localStorage.removeItem(this.profileKey);
      await Auth.signOut();
      Router.showAuthPage('login');
      Utils.toast('Votre compte a été supprimé.');
    } catch (error) {
      Utils.log('error', 'rgpd.delete_account', { message: error?.message || String(error) });
      Utils.toast('La suppression du compte a échoué.', 'error');
    }
  },

  reset() {
    this.persist({ ...this.defaults });
    this.render();
    Utils.toast('Préférences réinitialisées.');
  },
};

window.SettingsView = SettingsView;
