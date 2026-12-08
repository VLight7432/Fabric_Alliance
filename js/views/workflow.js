// Dossier industriel : consultation structurée, comparaison et preuves d'exécution.
const WorkflowView = {
  persistenceLoadStarted: false,
  persistenceCasesLoaded: false,
  availableCases: [],
  persistenceLoadedReference: null,
  realtimeCaseId: null,

  statusLabels: {
    rfq: 'Consultation publiée', comparison: 'Réponses reçues · à comparer',
    confirmed: 'Commande confirmée', in_production: 'Production en cours',
    quality_control: 'Contrôle qualité', shipped: 'Réception à confirmer',
    delivered: 'Dossier clôturé', disputed: 'Litige ouvert',
  },

  render(params = {}) {
    DemoStore.initialize();
    const root = document.getElementById('view-workflow');
    if (!root) return;
    const dossier = DemoStore.workflow;
    const supplier = App.state.role === 'supplier';
    const expert = App.state.role === 'expert';
    const stage = DemoStore.workflowStage();
    const stages = [['published', 'Publié'], ['comparison', 'Réponses'], ['selected', 'Sélection'], ['order', 'Commande'], ['production', 'Production'], ['quality', 'Qualité'], ['reception', 'Réception'], ['closed', 'Clôturé'], ['disputed', 'Litige']];
    const stageIndex = Math.max(0, stages.findIndex(item => item[0] === stage));
    const nextAction = dossier.nextAction?.[expert ? 'expert' : supplier ? 'supplier' : 'buyer']
      || (expert ? 'Suivre les missions et déposer les livrables convenus.' : 'Aucune action disponible.');
    const status = DemoStore.workflowStatusLabel();
    const days = Math.ceil((new Date(`${dossier.closingAt}T23:59:59`) - new Date()) / 86400000);
    root.innerHTML = `<div class="inner">
      <div class="page-header">
        <div class="page-header-left">
          <div class="label-mono">${Utils.safeText(dossier.type.toUpperCase())} · ${Utils.safeText(dossier.reference)}</div>
          <h1>${Utils.safeText(dossier.title)}</h1>
          <p>${Utils.safeText(dossier.buyer)} ↔ ${Utils.safeText(dossier.supplier)} · dernière activité ${new Date(dossier.updatedAt).toLocaleDateString('fr-FR')}</p>
        </div>
        <span class="status-badge ${stage === 'closed' ? 'done' : stage === 'disputed' ? 'pending' : 'progress'}">${Utils.safeText(status)}</span>
      </div>
      ${dossier.persistenceId ? '<button class="btn btn-ghost btn-sm" data-workflow-action="exportAudit">Exporter le journal d’audit</button>' : ''}
      ${this.caseSwitcher(dossier)}
      <div class="panel workflow-structured">
        <div class="panel-title">Consultation structurée <span class="panel-action">${supplier ? 'Vue fournisseur' : 'Vue acheteur'}</span></div>
        <div class="workflow-details">
          ${this.detail('Type', 'Production industrielle')}
          ${this.detail('Version du besoin', dossier.needVersion)}
          ${this.detail('Clôture des réponses', `${dossier.closingAt} · ${days >= 0 ? `${days} j restants` : 'clôturée'}`)}
          ${this.detail('Statut', status)}
          ${this.detail('Prochaine action', nextAction)}
          ${this.detail('Documents', `${dossier.documents.length} versions validées`)}
        </div>
        <div class="workflow-criteria"><strong>Critères pondérés</strong>
          ${Object.entries(dossier.criteria).map(([key, value]) => `<span class="badge badge-gray">${Utils.safeText({ price: 'Prix', leadTime: 'Délai', quality: 'Qualité' }[key] || key)} · ${value}%</span>`).join('')}
        </div>
      </div>
      <div class="panel workflow-timeline-panel"><div class="workflow-timeline">
        ${stages.map((item, index) => `<div class="workflow-stage">
          ${index < stages.length - 1 ? '<div class="workflow-stage-line"></div>' : ''}
          <div class="workflow-stage-marker ${index <= stageIndex ? 'is-complete' : 'is-pending'}">${index < stageIndex ? '✓' : index + 1}</div>
          <div class="label-mono">${item[1]}</div>
        </div>`).join('')}
      </div></div>
      ${supplier ? this.supplierConsultation(dossier) : expert ? this.expertConsultation(dossier) : this.buyerComparison(dossier)}
      ${!supplier && dossier.order?.reference ? this.purchaseOrderSummary(dossier) : ''}
      <div class="grid-2 workflow-proof-layout">
        <div class="panel workflow-proof-panel"><div class="panel-title">Preuves d'exécution</div>
          <div class="workflow-evidence-grid">
            ${this.evidence('Documents', dossier.documents.map(file => `${file.name} · ${file.version}`).join(' | ') || 'À déposer', dossier.documents.length ? 'versions tracées' : 'en attente')}
            ${this.evidence('Contrôle qualité', dossier.quality.report || 'À déposer après production', dossier.quality.status === 'approved' ? 'approuvé' : dossier.quality.status === 'submitted' ? 'à approuver' : 'en attente')}
            ${this.evidence('Commande', dossier.order.reference || 'À générer', dossier.order.reference ? 'formalisée' : 'en attente')}
            ${this.evidence('Facture', dossier.invoiceRef || 'Après expédition', dossier.invoiceRef ? 'émise' : 'en attente')}
            ${this.evidence('Litige', dossier.dispute.status === 'open' ? dossier.dispute.reason : 'Aucun litige', dossier.dispute.status === 'open' ? 'ouvert' : 'aucun')}
          </div>
          ${this.documentUpload(dossier)}
        </div>
        <div class="panel workflow-events-panel"><div class="panel-title">Événements de preuve</div>
          ${(dossier.events || []).slice(0, 7).map(event => `<div class="workflow-events-item"><strong class="workflow-event-label">${Utils.safeText(event.label)}</strong><div class="workflow-event-meta">${Utils.safeText(event.actor)} · ${new Date(event.at).toLocaleDateString('fr-FR')} — ${Utils.safeText(event.detail)}</div></div>`).join('')}
        </div>
      </div>
      ${this.iso9001Controls(dossier, supplier)}
      ${this.frameworkControlPanel(dossier, supplier)}
      <div class="panel workflow-next-action"><div class="panel-title">Prochaine action</div>
        <p class="workflow-next-action-copy">${Utils.safeText(nextAction)}</p>
        <div class="workflow-actions">${this.actions(dossier, supplier)}</div>
      </div>
    </div>`;
    this.bindActions(root);
    this.hydratePersistentWorkflow(params.caseId || params.reference || dossier.reference);
  },

  documentUpload(dossier) {
    if (!dossier.persistenceId) {
      return '<div class="info-box orange workflow-upload-note"><strong>Dépôt documentaire disponible sur un dossier connecté.</strong><span>Ouvrez un dossier synchronisé pour charger une preuve PDF, DOCX ou XLSX.</span></div>';
    }
    return `<div class="workflow-document-upload">
      <div>
        <strong>Ajouter une preuve</strong>
        <span>Formats acceptés : PDF, DOCX ou XLSX · 25 Mo maximum</span>
      </div>
      <div class="workflow-document-upload-controls">
        <label class="sr-only" for="workflow-document-type">Type de document</label>
        <select id="workflow-document-type" class="input" data-case-document-type>
          <option value="requirement">Besoin / spécification</option>
          <option value="qualification">Qualification fournisseur</option>
          <option value="quality_evidence">Preuve qualité</option>
          <option value="invoice">Facture</option>
          <option value="other">Autre preuve</option>
        </select>
        <label class="btn btn-ghost btn-sm workflow-document-picker">
          Choisir un fichier
          <input type="file" data-case-document data-case-id="${Utils.safeAttr(dossier.persistenceId)}" accept=".pdf,.docx,.xlsx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">
        </label>
      </div>
    </div>`;
  },

  async handleDocumentChange(input) {
    const file = input.files?.[0];
    const caseId = input.dataset.caseId;
    const documentType = document.querySelector('[data-case-document-type]')?.value || 'other';
    input.value = '';
    if (!file || !caseId) return;
    const extension = file.name.toLowerCase().split('.').pop();
    const allowedExtensions = new Set(['pdf', 'docx', 'xlsx']);
    const allowedTypes = new Set([
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'application/octet-stream',
    ]);
    if (!allowedExtensions.has(extension) || (file.type && !allowedTypes.has(file.type))) {
      Utils.toast('Le document doit être au format PDF, DOCX ou XLSX.', 'error');
      return;
    }
    try {
      await API.uploadCaseDocument(caseId, file, { documentType });
      Utils.toast('Document chargé dans le dossier.');
      this.persistenceLoadStarted = false;
      this.persistenceCasesLoaded = false;
      this.persistenceLoadedReference = null;
      this.render({ caseId });
    } catch (error) {
      Utils.log('error', 'workflow.upload_document', { message: error?.message || String(error), caseId });
      Utils.toast('Le document n’a pas pu être chargé.', 'error');
    }
  },

  bindActions(root) {
    root.onclick = event => {
      const button = event.target.closest('[data-workflow-action]');
      if (!button || !root.contains(button)) return;
      const confirmation = button.dataset.workflowConfirm;
      if (confirmation && !window.confirm(confirmation)) return;
      const action = button.dataset.workflowAction;
      if (action === 'exportAudit') {
        this.exportAudit();
        return;
      }
      const handler = DemoStore[action];
      if (typeof handler !== 'function') {
        Utils.log('error', 'workflow.unknown_action', { action });
        Utils.toast('Cette action n’est pas disponible.', 'error');
        return;
      }
      void (async () => {
        try {
          await handler.call(DemoStore);
          if (DemoStore._lastWorkflowPersistence) {
            await DemoStore._lastWorkflowPersistence;
            DemoStore._lastWorkflowPersistence = null;
          }
          App.buildSidebar();
          this.render(Router.currentParams);
        } catch (error) {
          Utils.log('error', 'workflow.action', {
            action,
            message: error?.message || String(error),
          });
          Utils.toast('L’action du dossier n’a pas pu être terminée.', 'error');
        }
      })();
    };
  },

  iso9001Controls(dossier, supplier) {
    const activeFrameworks = QualityFrameworks.active(SettingsView.preferences());
    const frameworkSummary = activeFrameworks.length
      ? activeFrameworks.map(item => `<span class="badge badge-gray">${Utils.safeText(item.label)}</span>`).join(' ')
      : '<span class="badge badge-orange">Aucun référentiel sélectionné</span>';
    const requirements = supplier ? [
      {
        label: 'Exigences client comprises et versionnées',
        detail: `${dossier.documents?.length || 0} document(s) disponible(s) · ${dossier.needVersion || 'version à confirmer'}`,
        done: Boolean(dossier.need?.requirements && dossier.needVersion && dossier.documents?.length),
      },

      {
        label: 'Capacité et qualification démontrées',
        detail: dossier.qualification?.verification || 'Déposer les preuves de qualification',
        done: Boolean(dossier.qualification?.certifications?.length && dossier.qualification?.capacity),
      },
      {
        label: 'Contrôles de production enregistrés',
        detail: dossier.quality?.report || 'Contrôle qualité à déposer',
        done: dossier.quality?.status === 'submitted' || dossier.quality?.status === 'approved',
      },
      {
        label: 'Libération après contrôle client',
        detail: dossier.quality?.status === 'approved' ? 'Expédition autorisée' : 'Expédition bloquée jusqu’à approbation',
        done: dossier.quality?.status === 'approved',
      },
      {
        label: 'Écarts et actions correctives tracés',
        detail: dossier.dispute?.status === 'open' ? 'Action corrective attendue' : 'Aucun écart ouvert',
        done: dossier.dispute?.status !== 'open',
      },
    ] : [
      {
        label: 'Besoin et critères d’achat documentés',
        detail: `${dossier.documents?.length || 0} document(s) contrôlé(s) · ${dossier.needVersion || 'version à préciser'}`,
        done: Boolean(dossier.need?.requirements && dossier.needVersion && dossier.documents?.length),
      },
      {
        label: 'Fournisseur qualifié avant engagement',
        detail: dossier.qualification?.verification || 'Qualification à compléter',
        done: Boolean(dossier.qualification?.certifications?.length && dossier.qualification?.capacity),
      },
      {
        label: 'Vérification produit / service',
        detail: dossier.quality?.report || 'Contrôle qualité à déposer',
        done: dossier.quality?.status === 'approved',
      },
      {
        label: 'Traçabilité des décisions',
        detail: `${dossier.events?.length || 0} événement(s) horodaté(s)`,
        done: (dossier.events?.length || 0) > 0,
      },
      {
        label: 'Non-conformités et actions correctives',
        detail: dossier.dispute?.status === 'open' ? 'Action requise : litige ouvert' : 'Aucune non-conformité ouverte',
        done: dossier.dispute?.status !== 'open',
      },
    ];
    const supplierAction = supplier && !requirements[1].done
      ? `<button class="btn btn-teal btn-sm" data-workflow-action="persistSupplierQualificationEvidence">Déposer mes preuves de qualification</button>`
      : '';
    return `<details class="panel iso-controls-panel"><summary class="panel-title">Maîtrise des achats · Référentiels actifs <span class="panel-action">contrôles du dossier · ouvrir</span></summary>
      <div class="framework-summary">${frameworkSummary}</div>
      <div class="framework-guidance">${activeFrameworks.map(item => `<div><strong>${Utils.safeText(item.label)}</strong><span>${Utils.safeText(item.purpose)}</span></div>`).join('')}</div>
      <div class="workflow-details">
        ${requirements.map(item => `<div><div class="workflow-requirement-head"><span class="badge ${item.done ? 'badge-green' : 'badge-orange'}">${item.done ? 'Conforme' : 'À compléter'}</span><strong class="workflow-requirement-label">${Utils.safeText(item.label)}</strong></div><div class="workflow-requirement-detail">${Utils.safeText(item.detail)}</div></div>`).join('')}
      </div>
      ${supplierAction ? `<div class="workflow-sub-action">${supplierAction}</div>` : ''}
      <div class="info-box teal workflow-info-spaced"><strong>Alignement opérationnel</strong><span>Les référentiels sélectionnés structurent les preuves du parcours. Ils ne constituent pas une certification automatique.</span></div>
    </details>`;
  },

  frameworkControlPanel(dossier, supplier) {
    const active = QualityFrameworks.active(SettingsView.preferences());
    const rows = active.flatMap(framework => framework.controls.map((label, index) => {
      const done = framework.id === 'iso9001'
        ? index === 0
          ? Boolean(dossier.need?.requirements && dossier.needVersion)
          : index === 1
            ? Boolean(dossier.qualification?.certifications?.length && dossier.qualification?.capacity)
            : index === 2
              ? dossier.quality?.status === 'approved'
              : dossier.dispute?.status !== 'open'
        : framework.id === 'iso27001'
          ? Boolean(dossier.documents?.length && dossier.events?.length)
          : false;
      return `<div class="framework-control-row"><span class="badge ${done ? 'badge-green' : 'badge-orange'}">${done ? 'Démontré' : 'À documenter'}</span><strong>${Utils.safeText(framework.label)} · ${Utils.safeText(label)}</strong><small>${done ? 'Preuve disponible dans le dossier.' : 'Contrôle à formaliser avant de considérer le référentiel couvert.'}</small></div>`;
    }));
    return `<details class="panel framework-controls-panel"><summary class="panel-title">Contrôles multi-référentiels <span class="panel-action">${rows.length} contrôles · ouvrir</span></summary>
      <div class="framework-controls-list">${rows.join('')}</div>
      <div class="info-box orange"><strong>Règle de gouvernance</strong><span>Un fournisseur ou candidat ne peut être considéré qualifié que si les contrôles applicables sont documentés et validés par le décideur autorisé.</span></div>
    </details>`;
  },

  async hydratePersistentWorkflow(identifier) {
    if (this.persistenceLoadStarted
      || App.state.demoMode
      || typeof API === 'undefined'
      || typeof SupabaseConfig === 'undefined'
      || !SupabaseConfig.isConfigured()) return;

    if (this.persistenceCasesLoaded) {
      const persisted = this.availableCases.find(item => item.id === identifier || item.reference === identifier);
      if (!persisted || this.persistenceLoadedReference === identifier) return;
      this.applyPersistentCase(persisted, identifier);
      this.render({ caseId: identifier });
      return;
    }

    this.persistenceLoadStarted = true;
    try {
      const cases = await API.getIndustrialCases({ limit: 50 });
      this.availableCases = cases;
      this.persistenceCasesLoaded = true;
      const persisted = cases.find(item => item.id === identifier || item.reference === identifier);
      if (persisted) this.applyPersistentCase(persisted, identifier);
      this.render();
    } catch (error) {
      Utils.log('error', 'workflow.load', { message: error?.message || String(error) });
    } finally {
      this.persistenceLoadStarted = false;
    }
  },

  applyPersistentCase(persisted, identifier) {
    if (persisted.payload && typeof persisted.payload === 'object') {
      DemoStore.workflow = {
        ...DemoStore.workflow,
        persistenceId: persisted.id,
        ...persisted.payload,
        events: (persisted.events || []).length
          ? persisted.events.map(event => ({
            at: event.created_at,
            label: event.label,
            actor: event.actor?.company
              || [event.actor?.first_name, event.actor?.last_name].filter(Boolean).join(' ')
              || event.actor_id
              || 'Plateforme',
            detail: event.detail || '',
          }))
          : persisted.payload.events,
      };
    }
    this.persistenceLoadedReference = identifier;
    if (this.realtimeCaseId !== persisted.id
      && typeof Realtime !== 'undefined'
      && typeof SupabaseConfig !== 'undefined'
      && SupabaseConfig.isConfigured()) {
      if (this.realtimeCaseId) Realtime.unsubscribe(`case_${this.realtimeCaseId}`);
      this.realtimeCaseId = persisted.id;
      Realtime.subscribeToIndustrialCase(persisted.id, () => {
        this.persistenceLoadedReference = null;
        this.persistenceCasesLoaded = false;
        this.render({ caseId: persisted.id });
      });
    }
  },

  async exportAudit() {
    const caseId = DemoStore.workflow.persistenceId;
    if (!caseId || typeof API === 'undefined') return Utils.toast('Journal indisponible pour ce dossier.', 'error');
    try {
      const rows = await API.getCaseAuditLog(caseId);
      const escape = value => {
        const text = value == null ? '' : typeof value === 'string' ? value : JSON.stringify(value);
        const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
        return `"${safe.replaceAll('"', '""')}"`;
      };
      const csv = [
        ['Date', 'Acteur', 'Action', 'Type', 'Entité', 'Avant', 'Après'].map(escape).join(';'),
        ...rows.map(row => [
          row.created_at,
          row.actor?.company || [row.actor?.first_name, row.actor?.last_name].filter(Boolean).join(' ') || row.actor_id,
          row.action,
          row.entity_type,
          row.entity_id,
          row.before_data,
          row.after_data,
        ].map(escape).join(';')),
      ].join('\r\n');
      const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${DemoStore.workflow.reference || 'dossier'}-audit.csv`;
      link.click();
      URL.revokeObjectURL(url);
      Utils.toast(`${rows.length} événement(s) exporté(s).`);
    } catch (error) {
      Utils.log('error', 'workflow.export_audit', { message: error?.message || String(error) });
      Utils.toast('Le journal d’audit n’a pas pu être exporté.', 'error');
    }
  },

  caseSwitcher(dossier) {
    if (this.availableCases.length < 2) return '';
    return `<div class="panel workflow-case-switcher"><div class="panel-title">Dossiers industriels <span class="panel-action">${this.availableCases.length} accessibles</span></div>
      <div class="workflow-case-list">
        ${this.availableCases.map(item => `<button class="btn ${item.reference === dossier.reference ? 'btn-primary' : 'btn-ghost'} btn-sm" data-route="workflow" data-case-id="${Utils.safeAttr(item.id)}">
          ${Utils.safeText(item.reference)} · ${Utils.safeText(item.title)}
        </button>`).join('')}
      </div>
    </div>`;
  },

  buyerComparison(dossier) {
    const proposals = dossier.proposals || [];
    return `<div class="panel workflow-comparison"><div class="panel-title">Matrice de comparaison <span class="panel-action">${proposals.length} réponse${proposals.length > 1 ? 's' : ''}</span></div>
      <div class="table-wrap"><table><tr><th>Fournisseur</th><th>Prix</th><th>Délai</th><th>Qualité / qualification</th><th>Score</th><th>Écart / décision</th></tr>
      ${proposals.map(proposal => {
        const score = this.score(proposal, proposals);
        const selected = dossier.decision?.selectedProposalId === proposal.id;
        return `<tr><td><strong>${Utils.safeText(proposal.supplier)}</strong><br><span class="label-mono">${Utils.safeText(proposal.version || 'V1')}</span></td>
          <td>${Number(proposal.amount).toLocaleString('fr-FR')} € HT<br><span class="label-mono">${score.priceDelta}</span></td>
          <td>${Utils.safeText(proposal.leadTime)}<br><span class="label-mono">${score.leadDelta}</span></td>
          <td>${Utils.safeText(proposal.qualityCommitment || proposal.quality)}<br><span class="badge badge-teal">${Utils.safeText((proposal.qualification?.certifications || []).join(' · ') || 'À qualifier')}</span></td>
          <td><strong>${score.total}/100</strong><br><span class="label-mono">${score.breakdown}</span></td>
          <td><span class="badge ${selected ? 'badge-green' : proposal.status === 'submitted' ? 'badge-orange' : 'badge-gray'}">${selected ? 'Retenue' : proposal.status === 'submitted' ? 'À comparer' : 'Non retenue'}</span></td></tr>`;
      }).join('')}</table></div>
      ${dossier.decision?.reason ? `<div class="info-box teal workflow-decision-info"><strong>Raison de décision :</strong> ${Utils.safeText(dossier.decision.reason)}</div>` : ''}
      ${!proposals.length ? '<div class="empty-state workflow-empty"><p>Aucune proposition reçue.</p></div>' : ''}
    </div>`;
  },

  purchaseOrderSummary(dossier) {
    const order = dossier.order;
    const proposal = dossier.proposals?.find(item => item.id === dossier.decision?.selectedProposalId);
    return `<div class="panel workflow-order-summary">
      <div class="panel-title">Bon de commande créé <span class="panel-action">${Utils.safeText(order.reference)}</span></div>
      <div class="workflow-details">
        ${this.detail('Fournisseur retenu', proposal?.supplier || dossier.supplier)}
        ${this.detail('Montant HT', `${Number(proposal?.amount || dossier.quote.amount || 0).toLocaleString('fr-FR')} €`)}
        ${this.detail('Délai contractuel', proposal?.leadTime || dossier.quote.leadTime)}
        ${this.detail('Échéance prévisionnelle', order.dueAt || dossier.dueAt)}
        ${this.detail('Statut', order.status === 'confirmed' ? 'En attente d’engagement fournisseur' : order.status)}
        ${this.detail('Conditions', order.paymentTerms || 'Paiement à 30 jours après réception')}
      </div>
      <div class="info-box teal workflow-info-spaced">
        <strong>BC rattaché au dossier ${Utils.safeText(dossier.reference)}</strong>
        <span>La commande est maintenant disponible dans Mes commandes avec ses jalons, documents et prochaines actions.</span>
      </div>
      <div class="workflow-order-actions">
        <button class="btn btn-primary btn-sm" data-route="orders">Ouvrir Mes commandes →</button>
        <button class="btn btn-ghost btn-sm" data-route="messages">Écrire au fournisseur</button>
      </div>
    </div>`;
  },

  supplierConsultation(dossier) {
    const proposal = dossier.proposals.find(item => App.state.demoMode
      ? item.participantId === DemoStore.supplier.id
      : item.supplierId || item.supplier_id);
    return `<div class="grid-2 workflow-qualification">
      <div class="panel"><div class="panel-title">Consultations à traiter <span class="panel-action">${dossier.closingAt}</span></div>
        <div class="workflow-details">${this.detail('Délai de réponse', `${dossier.closingAt} · ${new Date(dossier.closingAt) >= new Date() ? 'dans les temps' : 'clôturé'}`)}${this.detail('État de la proposition', proposal?.status === 'accepted' ? 'Retenue' : proposal ? 'Soumise · en attente' : 'À préparer')}${this.detail('Version', dossier.needVersion)}</div>
        <div class="label-mono workflow-qualification-label">Éléments requis pour être qualifié</div>
        <div class="workflow-required-documents">${dossier.quote.requiredDocuments.map(doc => `<span class="badge badge-gray">📎 ${Utils.safeText(doc)}</span>`).join('')}</div>
      </div>
      <div class="panel"><div class="panel-title">Engagement fournisseur</div>
        ${this.detail('Capacité', dossier.quote.capacityCommitment)}
        ${this.detail('Qualité', dossier.quote.qualityCommitment)}
        <div class="workflow-qualification-badges">${DemoStore.qualificationBadges(dossier.qualification).map(item => `<span class="badge badge-teal">${Utils.safeText(item)}</span>`).join('')}</div>
      </div>
    </div>`;
  },

  expertConsultation(dossier) {
    return `<div class="panel workflow-qualification">
      <div class="panel-title">Dossier d’expertise <span class="panel-action">Vue expert</span></div>
      <div class="workflow-details">
        ${this.detail('Référence', dossier.reference)}
        ${this.detail('État du dossier', DemoStore.workflowStatusLabel())}
        ${this.detail('Prochaine action', dossier.nextAction?.expert || 'Suivre la mission et cadrer les livrables')}
        ${this.detail('Documents disponibles', `${dossier.documents?.length || 0} pièce(s) de référence`)}
      </div>
      <div class="info-box purple workflow-info-spaced"><strong>Rôle expert</strong><span>Les actions de production, contrôle qualité et expédition sont réservées au fournisseur industriel. Les propositions d’expertise se gèrent depuis le catalogue des missions.</span></div>
    </div>`;
  },

  score(proposal, all) {
    const amounts = all.map(item => Number(item.amount || 0));
    const minAmount = Math.min(...amounts);
    const maxAmount = Math.max(...amounts);
    const price = maxAmount === minAmount ? 40 : Math.round(40 * (1 - (Number(proposal.amount) - minAmount) / (maxAmount - minAmount)));
    const weeks = Number.parseInt(String(proposal.leadTime).match(/\d+/)?.[0] || 99, 10);
    const lead = Math.max(0, 30 - Math.min(30, weeks * 4));
    const quality = proposal.qualification?.certifications?.length ? 30 : 20;
    return { total: price + lead + quality, breakdown: `${price}/40 · ${lead}/30 · ${quality}/30`, priceDelta: `${Number(proposal.amount).toLocaleString('fr-FR')} €`, leadDelta: `${weeks} sem.` };
  },
  detail(label, value) { return `<div><div class="label-mono">${Utils.safeText(label)}</div><div class="workflow-detail-value">${Utils.safeText(value)}</div></div>`; },
  evidence(label, value, status) { return `<div class="card workflow-evidence-card"><div class="label-mono">${Utils.safeText(label)}</div><div class="workflow-evidence-value">${Utils.safeText(value)}</div><span class="badge badge-gray">${Utils.safeText(status)}</span></div>`; },

  actions(dossier, supplier) {
    if (App.state.role === 'expert') {
      return '<span class="badge badge-gray">Les actions de production sont réservées au fournisseur industriel.</span>';
    }
    if (dossier.dispute.status === 'open') return '<span class="badge badge-gray">Traitement par le support · justificatifs attendus</span>';
    if (dossier.quote.status === 'pending' && supplier) return this.button('Envoyer la proposition', 'submitWorkflowQuote', 'btn-teal', 'Envoyer la proposition ?');
    if (dossier.quote.status === 'submitted' && !supplier) return this.button('Retenir et créer le BC', 'acceptWorkflowQuote', 'btn-primary', 'Retenir cette proposition et créer le bon de commande ?');
    if (dossier.order.status === 'confirmed' && supplier) return this.button('Engager la production', 'startWorkflowProduction', 'btn-teal', 'Confirmer l’engagement de délai ?');
    if (dossier.order.status === 'in_production' && supplier) return this.button('Déposer le contrôle qualité', 'submitWorkflowQuality', 'btn-teal', 'Déposer le contrôle qualité ?');
    if (dossier.order.status === 'quality_control' && dossier.quality.status === 'submitted' && !supplier) return this.button('Approuver les preuves qualité', 'approveWorkflowQuality', 'btn-primary', 'Approuver le contrôle qualité et autoriser l’expédition ?');
    if (dossier.order.status === 'quality_control' && dossier.quality.status === 'approved' && supplier) return this.button('Expédier la commande', 'shipWorkflowOrder', 'btn-primary', 'Confirmer l’expédition ?');
    if (dossier.order.status === 'shipped' && !supplier) return this.button('Confirmer la réception', 'confirmWorkflowDelivery', 'btn-green', 'Confirmer la réception conforme ?', 'btn-danger', 'Ouvrir un litige', 'openWorkflowDispute');
    return '<span class="badge badge-gray">En attente de l’autre partie · action bloquée</span>';
  },
  button(label, action, className, confirmation, secondClass, secondLabel, secondAction) {
    const actionName = /^[A-Za-z0-9_]+$/.test(String(action)) ? String(action) : '';
    const secondActionName = /^[A-Za-z0-9_]+$/.test(String(secondAction || '')) ? String(secondAction) : '';
    if (!actionName || typeof DemoStore?.[actionName] !== 'function') {
      Utils.log('error', 'workflow.invalid_action', { action });
      return '';
    }
    const first = `<button class="btn ${className}" data-workflow-action="${actionName}"${confirmation ? ` data-workflow-confirm="${Utils.safeAttr(confirmation)}"` : ''}>${label}</button>`;
    const second = secondLabel && secondActionName && typeof DemoStore?.[secondActionName] === 'function'
      ? `<button class="btn ${secondClass}" data-workflow-action="${secondActionName}">${secondLabel}</button>`
      : '';
    return `${first}${second}`;
  },
};
