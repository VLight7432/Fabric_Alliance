// js/utils.js — Shared helpers

const Utils = {
  log(level, event, context = {}) {
    const entry = {
      at: new Date().toISOString(),
      level,
      event,
      context,
    };
    try {
      const buffer = JSON.parse(localStorage.getItem('industrialflex_logs') || '[]');
      buffer.push(entry);
      localStorage.setItem('industrialflex_logs', JSON.stringify(buffer.slice(-100)));
    } catch {
      // Logging must never break the user flow when storage is unavailable.
    }
    const method = level === 'error' ? 'error' : level === 'warn' ? 'warn' : 'info';
    console[method](`[Fabric'alliance] ${event}`, context);
  },

  toast(msg, type = 'success') {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.className = `toast ${type} show`;
    clearTimeout(Utils._toastTimer);
    Utils._toastTimer = setTimeout(() => t.classList.remove('show'), 3000);
  },

  /**
   * Échappe une chaîne pour l'injecter en toute sécurité dans innerHTML.
   * À utiliser sur tout contenu issu de la DB / utilisateur.
   */
  escapeHTML(value) {
    const s = String(value ?? '');
    return s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  safeText(value) {
    return Utils.escapeHTML(value);
  },

  safeAttr(value) {
    return Utils.escapeHTML(value);
  },

  /**
   * Ne laisse passer que http(s) et mailto. Sinon retourne '#'.
   */
  safeUrl(url) {
    const raw = String(url ?? '').trim();
    if (!raw) return '#';
    try {
      const u = new URL(raw, window.location.origin);
      const allowed = ['http:', 'https:', 'mailto:'];
      return allowed.includes(u.protocol) ? u.href : '#';
    } catch {
      return '#';
    }
  },

  closeModal(id) {
    const m = document.getElementById(id);
    if (m) m.classList.remove('active');
  },

  openModal(id, html) {
    const m = document.getElementById(id);
    if (!m) return;
    m.innerHTML = html;
    m.classList.add('active');
    m.onclick = e => { if (e.target === m) m.classList.remove('active'); };
  },

  fmtPrice(val) {
    return val < 10 ? val.toFixed(2) + '€' : val.toLocaleString('fr') + '€';
  },

  stars(n) {
    return '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n));
  },

  urgencyBadge(u) {
    if (u === 'high') return '<span class="badge badge-red"><span class="dot"></span>Urgent</span>';
    if (u === 'medium') return '<span class="badge badge-orange"><span class="dot"></span>Standard</span>';
    return '<span class="badge badge-gray">Flexible</span>';
  },

  availBadge(a) {
    if (a === 'high') return `<span class="capacity-availability"><span class="avail-dot green"></span>Dispo. immédiate</span>`;
    if (a === 'medium') return `<span class="capacity-availability"><span class="avail-dot orange"></span>Dispo. sem. +2</span>`;
    return `<span class="capacity-availability"><span class="avail-dot red"></span>Dispo. J+21</span>`;
  },

  qualificationBadges(entity = {}) {
    const certifications = Array.isArray(entity.certifications)
      ? entity.certifications
      : (Array.isArray(entity.certif) ? entity.certif : (entity.certif ? [entity.certif] : []));
    const badges = [];
    if (entity.certified || certifications.length) badges.push(`✓ ${certifications.join(' · ') || 'Certifié'}`);
    if (entity.volume || entity.capacity) badges.push(`Capacité ${entity.capacity || entity.volume}`);
    if (entity.deliveryRate) badges.push(`Livraison ${entity.deliveryRate}`);
    if (entity.verification || entity.verified) badges.push(entity.verification || 'Profil vérifié');
    return badges.length ? badges : ['Qualification à compléter'];
  },
};
