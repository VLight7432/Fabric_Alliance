// Deterministic feasibility rules for the local production-capacity pilot.
(function (root) {
  const text = value => String(value ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const list = value => Array.isArray(value) ? value : String(value ?? '').split(/[,;·]/).map(v => v.trim()).filter(Boolean);
  const date = value => {
    const parsed = value ? new Date(value) : null;
    return parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
  };
  const number = value => {
    const match = String(value ?? '').replace(',', '.').match(/\d+(?:\.\d+)?/);
    return match ? Number(match[0]) : null;
  };
  const processMatch = (need, capacity) => {
    const required = list(need.processes || need.process || need.operations);
    const available = list(capacity.processes || capacity.process || capacity.title);
    return required.every(req => available.some(provided => text(provided).includes(text(req)) || text(req).includes(text(provided))));
  };
  function evaluate(need = {}, capacity = {}, now = new Date()) {
    const criteria = [];
    const add = (key, label, ok, reason, blocking = true) => criteria.push({ key, label, ok: Boolean(ok), reason, blocking });
    const materials = list(capacity.materials || capacity.material);
    const certifications = list(capacity.certifications || capacity.certif || capacity.certification);
    const requiredCerts = list(need.certifications || need.certification || need.certificationRequired);
    const requiredTolerance = number(need.tolerance || need.toleranceMm);
    const capacityTolerance = number(capacity.tolerance || capacity.toleranceMm || capacity.precision);
    const monthly = number(capacity.monthlyVolume || capacity.volume);
    const quantity = number(need.quantityTotal || need.quantity);
    const firstLot = date(need.firstLotDate || need.firstLotDeadline || need.deadline);
    const start = date(capacity.startDate || capacity.availableFrom);
    const processOk = processMatch(need, capacity);
    const materialOk = !need.material || materials.some(material => text(material).includes(text(need.material)) || text(need.material).includes(text(material)));
    const toleranceOk = !requiredTolerance || (capacityTolerance !== null && capacityTolerance <= requiredTolerance);
    const certOk = requiredCerts.every(required => certifications.some(cert => text(cert).includes(text(required)) || text(required).includes(text(cert))));
    const availabilityOk = !firstLot || !start || start <= firstLot;
    const volumeOk = !quantity || monthly === null || monthly >= quantity;
    add('process', 'Procédé', processOk, processOk ? 'Procédé couvert' : `Procédé requis : ${need.process || 'à préciser'}`, true);
    add('material', 'Matière', materialOk, materialOk ? 'Matière acceptée' : `Matière non couverte : ${need.material || 'à préciser'}`, materials.length > 0);
    add('tolerance', 'Tolérance', toleranceOk, toleranceOk ? 'Tolérance compatible' : `Tolérance fournisseur insuffisante (${capacity.tolerance || capacity.precision || 'non renseignée'})`, capacityTolerance !== null);
    add('certification', 'Certification', certOk, certOk ? 'Certification vérifiée' : `Certification manquante : ${requiredCerts.join(', ') || 'à préciser'}`, requiredCerts.length > 0 && certifications.length > 0);
    add('availability', 'Disponibilité', availabilityOk, availabilityOk ? 'Démarrage compatible' : `Démarrage après le ${firstLot?.toLocaleDateString('fr-FR') || 'délai demandé'}`, !firstLot || Boolean(start));
    add('volume', 'Volume', volumeOk, volumeOk ? 'Volume mensuel suffisant' : `Volume mensuel insuffisant (${capacity.monthlyVolume || capacity.volume || 'non renseigné'})`, !quantity || monthly !== null);
    const blocking = criteria.filter(item => item.blocking && !item.ok);
    const status = blocking.length ? 'non compatible' : criteria.some(item => !item.ok) ? 'à confirmer' : 'compatible';
    const score = Math.round(criteria.filter(item => item.ok).length / criteria.length * 100);
    return {
      status,
      score,
      criteria,
      reasons: blocking.length ? blocking.map(item => item.reason) : criteria.filter(item => !item.ok).map(item => item.reason),
      nextAction: status === 'compatible' ? 'Inviter le fournisseur à chiffrer par lot' : status === 'à confirmer' ? 'Demander les justificatifs manquants' : 'Écarter ou revoir le périmètre technique',
    };
  }
  root.CapacityFeasibility = { evaluate, list, number };
  if (typeof module !== 'undefined') module.exports = root.CapacityFeasibility;
})(typeof window !== 'undefined' ? window : globalThis);
