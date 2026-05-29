// js/utils.js — Shared helpers

const Utils = {
  toast(msg, type = 'success') {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.className = `toast ${type} show`;
    clearTimeout(Utils._toastTimer);
    Utils._toastTimer = setTimeout(() => t.classList.remove('show'), 3000);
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
};
