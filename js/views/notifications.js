// js/views/notifications.js

const NotificationsView = {
  filter: 'all',
  realtimeUserId: null,

  async render() {
    let notifications = App.state.demoMode ? DemoStore.notifications() : (DB.notifications || []);
    this.remoteMode = false;
    try {
      const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
      if (session && typeof SupabaseConfig !== 'undefined' && SupabaseConfig.isConfigured() && typeof API !== 'undefined') {
        const remote = await API.getNotifications();
        notifications = remote.map(item => this.normalizeRemote(item));
        DB.notifications = notifications;
        this.remoteMode = true;
        const userId = session.user.id;
        if (this.realtimeUserId !== userId && typeof Realtime !== 'undefined') {
          if (this.realtimeUserId) Realtime.unsubscribe(`notifications_${this.realtimeUserId}`);
          this.realtimeUserId = userId;
          Realtime.subscribeToNotifications(userId, item => {
            DB.notifications = [this.normalizeRemote(item), ...(DB.notifications || [])]
              .filter((notification, index, list) => list.findIndex(candidate => candidate.id === notification.id) === index);
            App.buildShell();
            this.render();
          });
        }
      }
    } catch (error) {
      Utils.log('error', 'notifications.load', { message: error?.message || String(error) });
      Utils.toast('Notifications distantes indisponibles. Aucune donnée de démonstration n’a été affichée.', 'error');
    }
    const visible = this.filter === 'unread' ? notifications.filter(item => !item.read) : notifications;
    const groups = [
      ['high', 'Priorité haute'],
      ['medium', 'À traiter'],
      ['low', 'Information'],
    ].map(([severity, label]) => ({
      severity,
      label,
      items: visible.filter(item => item.severity === severity),
    })).filter(group => group.items.length);

    document.getElementById('view-notifications').innerHTML = `
      <div class="inner">
        <div class="page-header">
          <div class="page-header-left">
            <h1>Notifications</h1>
            <p>Les actions métier déduites de vos messages, dossiers et opérations.</p>
          </div>
          <button class="btn btn-ghost" data-notification-action="mark-all">Tout marquer comme lu</button>
        </div>
        <div class="notifications-toolbar">
          <div class="notifications-filters" role="tablist" aria-label="Filtrer les notifications">
            <button class="chip ${this.filter === 'all' ? 'active' : ''}" data-notification-action="filter" data-filter="all">Toutes <span>${notifications.length}</span></button>
            <button class="chip ${this.filter === 'unread' ? 'active' : ''}" data-notification-action="filter" data-filter="unread">Non lues <span>${notifications.filter(item => !item.read).length}</span></button>
          </div>
          <span class="label-mono">${notifications.filter(item => !item.read).length} À TRAITER</span>
        </div>
        ${groups.length ? groups.map(group => `
          <section class="notification-group">
            <h2 class="notification-group-title"><span class="dot"></span>${Utils.safeText(group.label)} <span>(${group.items.length})</span></h2>
            <div class="notification-list">
              ${group.items.map(notification => this.card(notification)).join('')}
            </div>
          </section>
        `).join('') : `
          <div class="empty-state">
            <div class="empty-icon">✓</div>
            <h3>${this.filter === 'unread' ? 'Aucune notification non lue' : 'Aucune notification'}</h3>
            <p>Votre espace métier est à jour. Les prochaines actions apparaîtront ici automatiquement.</p>
          </div>
        `}
      </div>`;
  },

  normalizeRemote(item) {
    return {
      ...item,
      id: item.id,
      type: item.type,
      title: item.title,
      body: item.body || '',
      read: Boolean(item.read_at),
      date: item.created_at,
      severity: item.data?.severity || (item.type === 'order' || item.type === 'workflow' ? 'high' : 'medium'),
      action: item.data?.action || 'Ouvrir',
      route: item.data?.route || 'dashboard',
      target: item.data?.target || item.data?.production_need_id || item.data?.expert_id || null,
      targetKind: item.data?.production_need_id ? 'production_need' : item.data?.expert_id ? 'expert' : null,
      remote: true,
    };
  },

  card(notification) {
    const icons = { message: 'MSG', workflow: 'WF', capacity: 'CAP', expertise: 'EXP', order: 'CMD', invoice: 'FAC' };
    return `
      <article class="notification-card severity-${Utils.safeAttr(notification.severity)} ${notification.read ? '' : 'unread'}">
        <div class="notification-icon" aria-hidden="true">${icons[notification.type] || 'INFO'}</div>
        <div class="notification-content">
          <div class="notification-title">${Utils.safeText(notification.title)} ${notification.read ? '' : '<span class="badge badge-orange">Non lue</span>'}</div>
          <div class="notification-body">${Utils.safeText(notification.body)}</div>
          <div class="notification-meta"><span>${Utils.safeText(notification.type)}</span><span>${Utils.safeText(notification.date)}</span></div>
        </div>
        <div class="notification-actions">
          <button class="btn btn-primary btn-sm" data-notification-id="${Utils.safeAttr(notification.id)}">${Utils.safeText(notification.action || 'Ouvrir')}</button>
        </div>
      </article>`;
  },

  setFilter(filter) {
    this.filter = filter;
    this.render();
  },

  async markAll() {
    try {
      if (this.remoteMode && typeof API !== 'undefined') await API.markAllNotificationsRead();
      else DemoStore.markAllNotificationsRead();
      App.buildShell();
      await this.render();
    } catch (error) {
      Utils.log('error', 'notifications.mark_all', { message: error?.message || String(error) });
      Utils.toast('Les notifications n’ont pas pu être mises à jour.', 'error');
    }
  },

  async open(id) {
    const notification = (DB.notifications || []).find(item => String(item.id) === String(id))
      || DemoStore.markNotificationRead(id);
    if (!notification) return;
    if (notification.remote && !notification.read) {
      try {
        await API.markNotificationRead(id);
        notification.read = true;
      } catch (error) {
        Utils.log('error', 'notifications.mark_read', { message: error?.message || String(error), notificationId: id });
      }
    } else if (!notification.remote) {
      DemoStore.markNotificationRead(id);
    }
    App.buildShell();
    if (notification.type === 'capacity' || notification.type === 'expertise') {
      if (notification.remote) {
        const params = notification.targetKind === 'production_need'
          ? { need: notification.target }
          : notification.targetKind === 'expert'
            ? { detail: notification.target }
            : {};
        Router.navigate(notification.route, params);
      }
      else if (notification.target) DemoStore.openConsultation(notification.target);
      else Router.navigate(notification.route);
      return;
    }
    if (notification.type === 'message') {
      MessagesView.selectedId = notification.target || null;
      Router.navigate('messages');
      return;
    }
    if (notification.type === 'order' && notification.target) {
      Router.navigate('orders');
      setTimeout(() => OrdersView.open(notification.target), 0);
      return;
    }
    if (notification.type === 'invoice' && notification.target) {
      Router.navigate('invoices');
      setTimeout(() => InvoicesView.open(notification.target), 0);
      return;
    }
    if (notification.type === 'workflow' && notification.target) {
      Router.navigate('workflow', { caseId: notification.target });
      return;
    }
    Router.navigate(notification.route);
  },
};
