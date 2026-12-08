// Shared in-browser workspace used exclusively by the presentation mode.
const DemoStore = {
  workflow: null,

  buyer: {
    id: 'demo-buyer',
    company: 'Ateliers du Nord',
    name: 'Camille Martin',
  },
  supplier: {
    id: 'demo-supplier',
    company: "Atelier Fabric'alliance",
    name: 'Alexandre Bernard',
  },
  expert: {
    id: 'demo-expert',
    company: 'Expertise Industrie Conseil',
    name: 'Sophie Martin',
  },

  initialize() {
    DB.conversations = DB.conversations || [{
      id: 'conv-demo',
      participants: [this.buyer.id, this.supplier.id],
      subject: 'Commande #CMD-1047',
      updatedAt: '2026-09-09T09:30:00',
    }, {
      id: 'conv-rfq-demo',
      participants: [this.buyer.id, this.supplier.id],
      subject: 'RFQ-2026-001 · 500 flasques inox',
      caseId: 'case-demo-1',
      updatedAt: '2026-03-05T14:20:00',
    }];
    DB.messages = DB.messages || [
      { id: 'msg-1', conversationId: 'conv-demo', senderId: this.supplier.id, body: 'Votre commande #CMD-1047 est prête à être expédiée.', createdAt: '2026-09-09T09:30:00' },
      { id: 'msg-2', conversationId: 'conv-demo', senderId: this.buyer.id, body: 'Merci, pouvez-vous confirmer le créneau de livraison ?', createdAt: '2026-09-09T09:35:00' },
      { id: 'msg-rfq-1', conversationId: 'conv-rfq-demo', senderId: this.supplier.id, body: 'Proposition reçue : 10 850 € HT, délai 6 semaines, matière 3.1.', createdAt: '2026-03-05T14:20:00' },
    ];
    DB.capacityProposals = DB.capacityProposals || [];
    DB.missionRequests = DB.missionRequests || [];
    DB.expertContracts = DB.expertContracts || [];
    DB.invoices = DB.invoices || [];
    if (!DB.experts.some(expert => expert.ownerId === this.expert.id)) {
      DB.experts.unshift({
        id: 'demo-expert-profile',
        ownerId: this.expert.id,
        emoji: 'SM',
        name: this.expert.name,
        title: 'Experte industrialisation & qualité',
        company: this.expert.company,
        location: 'Lyon · France',
        experience: '15 ans',
        experienceYears: 15,
        rating: 5,
        reviews: 0,
        rate: 850,
        rateUnit: 'jour',
        available: true,
        availability: 'available',
        availText: 'Disponible sous 1 semaine',
        certif: ['ISO 9001', 'Auditrice interne'],
        certifications: ['ISO 9001', 'Auditrice interne'],
        references: ['Automobile', 'Équipements industriels'],
        desc: 'Accompagnement des industriels sur l’industrialisation, la qualité fournisseur et la résolution de problèmes.',
        bio: 'Accompagnement des industriels sur l’industrialisation, la qualité fournisseur et la résolution de problèmes.',
        skills: ['AMDEC', '8D', 'Audit fournisseur', 'Industrialisation'],
        domains: ['Qualité', 'Mécanique'],
        interventionMode: 'hybrid',
        confidentiality: 'NDA requis avant accès aux données sensibles.',
        qualificationStatus: 'qualified',
        verified: true,
        missions: 4,
        reviews_list: [],
        updatedAt: new Date().toISOString(),
      });
    }
    DB.orders = (DB.orders || []).map((order, index) => {
      order.demoSupplierId ||= index % 2 === 0 ? this.supplier.id : 'demo-supplier-other';
      order.dossierRef ||= index === 0 ? 'RFQ-2026-001' : null;
      order.quantity ||= index === 0 ? 500 : 1;
      order.lots ||= index === 0 ? [{ reference: 'LOT-01', quantity: 250 }, { reference: 'LOT-02', quantity: 250 }] : [];
      order.risk ||= ['pending', 'progress'].includes(order.status) ? 'medium' : 'low';
      order.plannedAt ||= order.date;
      order.lastEvent ||= { label: order.status === 'done' ? 'Commande clôturée' : 'Commande créée', at: order.date };
      return order;
    });
    this.workflow = this.workflow || {
      id: 'case-demo-1',
      reference: 'RFQ-2026-001',
      type: 'production',
      needVersion: 'Rev C · 04/03/2026',
      status: 'comparison',
      dueAt: '2027-01-15',
      publishedAt: '2026-12-01',
      closingAt: '2026-12-18',
      criteria: { price: 40, leadTime: 30, quality: 30 },
      requiredDocuments: ['Plan-flasque-revC.pdf', 'Cahier-des-charges.xlsx', 'Certificat matière 3.1'],
      nextAction: {
        buyer: 'Comparer les propositions et formaliser le bon de commande',
        supplier: 'Répondre avant le 18/12/2026 avec les pièces de qualification',
      },
      participants: [
        { role: 'buyer', id: this.buyer.id, name: this.buyer.company },
        { role: 'supplier', id: this.supplier.id, name: 'Méca Precision SAS' },
      ],
      title: '500 flasques usinées inox 316L',
      buyer: this.buyer.company,
      supplier: 'Méca Precision SAS',
      need: {
        process: 'Tournage CNC',
        material: 'Inox 316L',
        quantity: '500 pièces',
        deadline: '15 avril 2026',
        requirements: 'Flasques Ø80 mm, épaisseur 12 mm, tolérance IT7. Livraison en 3 lots sur 6 semaines.',
        documents: ['Plan-flasque-revC.pdf', 'Cahier-des-charges.xlsx'],
      },
      quote: {
        status: 'submitted',
        amount: 10850,
        leadTime: '6 semaines',
        validity: '30 jours',
        note: 'Matière certifiée 3.1 incluse. Contrôle dimensionnel sur premier article.',
        version: 'V1 · 05/12/2026',
        requiredDocuments: ['Devis signé', 'Certificat matière 3.1', 'Plan de contrôle'],
        capacityCommitment: '2 lots/semaine · capacité réservée à réception du BC',
        qualityCommitment: 'Premier article + rapport dimensionnel 12 points',
      },
      order: {
        reference: null,
        status: 'rfq',
        tracking: null,
      },
      quality: {
        status: 'pending',
        result: null,
        report: null,
        documents: [],
      },
      documents: [
        { name: 'Plan-flasque-revC.pdf', version: 'Rev C', status: 'validé', type: 'Plan' },
        { name: 'Cahier-des-charges.xlsx', version: 'V2', status: 'validé', type: 'Spécification' },
      ],
      decision: { shortlist: [], selectedProposalId: null, reason: null },
      qualification: {
        certifications: ['ISO 9001', 'Matière 3.1'],
        capacity: '5 000 pièces/mois · capacité réservée',
        deliveryRate: '98% de livraisons à l’heure',
        verification: 'Profil vérifié le 02/12/2026',
      },
      dispute: {
        status: 'none',
        reason: null,
      },
      proposals: [{
        id: 'proposal-demo-rfq',
        participantId: this.supplier.id,
        supplier: 'Méca Precision SAS',
        amount: 10850,
        leadTime: '6 semaines',
        quality: 'Matière 3.1 + contrôle dimensionnel premier article',
        status: 'submitted',
      }],
      nextAction: {
        buyer: 'Comparer les propositions et formaliser le bon de commande',
        supplier: 'Attendre la décision de l’acheteur',
      },
      events: [
        { at: '2026-12-01T09:00:00', label: 'Consultation publiée', actor: 'Ateliers du Nord', detail: 'Plan revC et cahier des charges disponibles' },
        { at: '2026-12-05T14:20:00', label: 'Proposition reçue', actor: 'Méca Precision SAS', detail: '10 850 € HT · 6 semaines · engagement qualité' },
      ],
      updatedAt: '2026-12-05T14:20:00',
    };
    // Keep demo data compatible with older sessions created before the explicit case model.
    const dossier = this.workflow;
    dossier.type ||= 'production';
    dossier.status ||= 'published';
    dossier.dueAt ||= '2026-04-15';
    dossier.participants ||= [{ role: 'buyer', id: this.buyer.id, name: dossier.buyer }, { role: 'supplier', id: this.supplier.id, name: dossier.supplier }];
    dossier.proposals ||= [];
    dossier.events ||= [];
    dossier.nextAction ||= {};
    dossier.criteria ||= { price: 40, leadTime: 30, quality: 30 };
    dossier.requiredDocuments ||= dossier.need.documents || [];
    dossier.documents ||= [];
    dossier.decision ||= { shortlist: [], selectedProposalId: null, reason: null };
    dossier.qualification ||= { certifications: [], capacity: 'À vérifier', deliveryRate: 'Non communiqué', verification: 'Vérification en cours' };
    dossier.quote.requiredDocuments ||= ['Devis signé', 'Certificat matière 3.1', 'Plan de contrôle'];
    dossier.quote.capacityCommitment ||= 'À confirmer';
    dossier.quote.qualityCommitment ||= dossier.quote.note;
    dossier.quote.version ||= 'V1';
    dossier.quality.documents ||= [];
    dossier.proposals.forEach(proposal => {
      proposal.version ||= dossier.quote.version;
      proposal.requiredDocuments ||= dossier.quote.requiredDocuments;
      proposal.capacityCommitment ||= dossier.quote.capacityCommitment;
      proposal.qualityCommitment ||= dossier.quote.qualityCommitment;
      proposal.qualification ||= dossier.qualification;
    });
    if (!this._persistenceRequested
      && typeof API !== 'undefined'
      && typeof SupabaseConfig !== 'undefined'
      && SupabaseConfig.isConfigured()
      && typeof App !== 'undefined'
      && App.state.role === 'buyer') {
      this._persistenceRequested = true;
      API.persistWorkflowSnapshot(this.workflow).catch(error => {
        this._persistenceRequested = false;
        Utils.log('error', 'workflow.create_persistence', {
          message: error?.message || String(error),
        });
      });
    }
  },

  isActive() {
    return App.state.demoMode === true;
  },

  account(role = App.state.role) {
    if (role === 'expert') return this.expert;
    return role === 'supplier' ? this.supplier : this.buyer;
  },

  otherAccount() {
    return this.account(App.isProviderRole() ? 'buyer' : 'supplier');
  },

  unreadMessageCount(role = App.state.role) {
    this.initialize();
    const accountId = this.account(role).id;
    return (DB.messages || []).filter(message => message.senderId !== accountId && !message.readAt).length;
  },

  notifications(role = App.state.role) {
    this.initialize();
    DB.notificationReads ||= {};
    const accountId = this.account(role).id;
    const items = [];
    const add = notification => {
      const readKey = `${role}:${notification.id}`;
      const dismissed = DB.notificationDismissed?.[readKey];
      if (dismissed) return;
      items.push({
        ...notification,
        read: Boolean(DB.notificationReads[readKey] || notification.read),
      });
    };
    const dateOf = (value, fallback = '2026-12-01T09:00:00') => value || fallback;

    (DB.messages || [])
      .filter(message => message.senderId !== accountId && !message.readAt)
      .forEach(message => add({
        id: `message:${message.id}`,
        type: 'message',
        title: 'Nouveau message contextualisé',
        body: message.body,
        date: dateOf(message.createdAt),
        route: 'messages',
        action: 'Ouvrir les messages',
        target: message.conversationId,
        severity: 'medium',
      }));

    if (this.workflowNeedsAction(role)) {
      const action = this.workflow.nextAction?.[role] || 'Ouvrir le dossier et traiter la prochaine action';
      add({
        id: `workflow:${this.workflow.id}`,
        type: 'workflow',
        title: `Action requise · ${this.workflow.reference}`,
        body: action,
        date: dateOf(this.workflow.updatedAt, this.workflow.publishedAt),
        route: 'workflow',
        action: 'Ouvrir le workflow',
        target: this.workflow.id,
        severity: this.workflow.dispute?.status === 'open' ? 'high' : 'medium',
      });
    }

    this.consultations(role)
      .filter(consultation => {
        if (consultation.sourceType === 'workflow') return false;
        if (['supplier', 'expert'].includes(role)) return consultation.state === 'todo';
        return ['published', 'compare', 'selected'].includes(consultation.state);
      })
      .forEach(consultation => add({
        id: `consultation:${consultation.id}`,
        type: consultation.sourceType === 'mission' ? 'expertise' : 'capacity',
        title: `${consultation.typeLabel} à traiter · ${consultation.reference}`,
        body: consultation.nextAction,
        date: dateOf(consultation.closingAt, '2026-12-18T18:00:00'),
        route: consultation.sourceType === 'mission' ? 'expertise' : 'capacity',
        action: 'Ouvrir la consultation',
        target: consultation.id,
        severity: consultation.deadline && consultation.deadline < '2026-12-31' ? 'high' : 'medium',
      }));

    (DB.orders || [])
      .filter(order => {
        const normalized = typeof OrdersModel !== 'undefined' ? OrdersModel.normalize(order) : order;
        return role === 'buyer'
          ? ['pending', 'progress', 'shipped', 'quality_control', 'disputed'].includes(normalized.status) || normalized.risk === 'high'
          : order.demoSupplierId === this.supplier.id && !['done', 'delivered'].includes(normalized.status);
      })
      .forEach((order, index) => add({
        id: `order:${order.ref || order.reference || index}`,
        type: 'order',
        title: `Commande à suivre · ${order.ref || order.reference}`,
        body: `${order.product || 'Commande'} · ${(typeof OrdersModel !== 'undefined' ? OrdersModel.normalize(order).nextAction : order.status === 'progress' ? 'En transit' : 'En attente')}`,
        date: dateOf(order.updatedAt || order.date),
        route: 'orders',
        action: 'Ouvrir les commandes',
        target: order.ref || order.reference,
        severity: order.status === 'disputed' || (typeof OrdersModel !== 'undefined' && OrdersModel.normalize(order).risk === 'high') ? 'high' : order.status === 'pending' ? 'medium' : 'low',
      }));

    (DB.invoices || [])
      .filter(invoice => !['paid', 'payée', 'settled'].includes(String(invoice.status || '').toLowerCase()))
      .forEach((invoice, index) => add({
        id: `invoice:${invoice.id || invoice.reference || invoice.ref || index}`,
        type: 'invoice',
        title: `Facture à vérifier · ${invoice.reference || invoice.ref || invoice.id}`,
        body: invoice.amount ? `${invoice.amount.toLocaleString('fr-FR')} € à traiter` : 'Un document financier nécessite votre attention.',
        date: dateOf(invoice.date || invoice.createdAt),
        route: 'invoices',
        action: 'Ouvrir les factures',
        target: invoice.id || invoice.reference || invoice.ref,
        severity: 'medium',
      }));

    const severityRank = { high: 0, medium: 1, low: 2 };
    return items.sort((a, b) => severityRank[a.severity] - severityRank[b.severity] || String(b.date).localeCompare(String(a.date)));
  },

  unreadNotificationCount(role = App.state.role) {
    return this.notifications(role).filter(notification => !notification.read).length;
  },

  markNotificationRead(id, role = App.state.role) {
    this.initialize();
    const notification = this.notifications(role).find(item => item.id === id) || null;
    DB.notificationReads ||= {};
    DB.notificationReads[`${role}:${id}`] = true;
    if (String(id).startsWith('message:')) {
      const messageId = String(id).slice('message:'.length);
      const message = (DB.messages || []).find(item => String(item.id) === messageId);
      if (message) message.readAt = '2026-12-07T16:26:17.065+01:00';
    }
    return notification;
  },

  markAllNotificationsRead(role = App.state.role) {
    const notifications = this.notifications(role);
    notifications.forEach(notification => {
      DB.notificationReads[`${role}:${notification.id}`] = true;
      if (notification.type === 'message') {
        const messageId = String(notification.id).slice('message:'.length);
        const message = (DB.messages || []).find(item => String(item.id) === messageId);
        if (message) message.readAt = '2026-12-07T16:26:17.065+01:00';
      }
    });
  },

  dismissNotification(id, role = App.state.role) {
    this.initialize();
    DB.notificationDismissed ||= {};
    DB.notificationDismissed[`${role}:${id}`] = true;
  },

  workflowNeedsAction(role = App.state.role) {
    this.initialize();
    const dossier = this.workflow;
    if (dossier.dispute.status === 'open') return true;
    if (dossier.quote.status === 'pending') return ['supplier', 'expert'].includes(role);
    if (dossier.quote.status === 'submitted') return role === 'buyer';
    if (dossier.order.status === 'confirmed') return ['supplier', 'expert'].includes(role);
    if (dossier.order.status === 'in_production') return ['supplier', 'expert'].includes(role);
    if (dossier.order.status === 'quality_control') {
      return dossier.quality.status === 'submitted' ? role === 'buyer' : ['supplier', 'expert'].includes(role);
    }
    return dossier.order.status === 'shipped' && role === 'buyer';
  },

  workflowStage() {
    this.initialize();
    const dossier = this.workflow;
    if (dossier.dispute.status === 'open') return 'disputed';
    if (dossier.order.status === 'delivered') return 'closed';
    if (dossier.order.status === 'shipped') return 'reception';
    if (dossier.order.status === 'quality_control') return 'quality';
    if (dossier.order.status === 'in_production') return 'production';
    if (dossier.order.status === 'confirmed') return 'order';
    if (dossier.quote.status === 'accepted') return 'selected';
    if (dossier.quote.status === 'submitted') return 'comparison';
    return 'published';
  },

  workflowStatusLabel() {
    return {
      published: 'Consultation publiée',
      comparison: 'Réponses reçues · à comparer',
      selected: 'Proposition retenue',
      order: 'Commande à formaliser',
      production: 'Production en cours',
      quality: 'Contrôle qualité',
      reception: 'Réception à confirmer',
      closed: 'Dossier clôturé',
      disputed: 'Litige ouvert',
    }[this.workflowStage()] || 'À traiter';
  },

  addWorkflowEvent(label, actor, detail) {
    this.initialize();
    const event = { at: new Date().toISOString(), label, actor, detail };
    this.workflow.events.unshift(event);
    this.workflow.updatedAt = event.at;
    if (typeof API !== 'undefined' && typeof API.persistWorkflowSnapshot === 'function') {
      this._lastWorkflowPersistence = API.persistWorkflowSnapshot(this.workflow, {
        event: { type: 'workflow_transition', label, detail },
      }).catch(error => {
        Utils.log('error', 'workflow.persist_snapshot', { message: error?.message || String(error) });
        if (typeof SupabaseConfig !== 'undefined' && SupabaseConfig.isConfigured()) {
          Utils.toast('Le dossier local est à jour, mais la synchronisation Supabase a échoué.', 'error');
        }
      });
    } else {
      this._lastWorkflowPersistence = Promise.resolve({ persisted: false, reason: 'api_unavailable' });
    }
    return this._lastWorkflowPersistence;
  },

  syncWorkflowOrder(status, fields = {}) {
    this.initialize();
    const order = (DB.orders || []).find(item =>
      item.workflowId === this.workflow.id ||
      item.caseId === this.workflow.id ||
      item.reference === this.workflow.order?.reference
    );
    if (!order) return;
    order.status = status;
    Object.assign(order, fields);
    order.updatedAt = this.workflow.updatedAt || new Date().toISOString();
    order.lastEvent = {
      label: fields.eventLabel || order.lastEvent?.label || status,
      actor: fields.eventActor || this.account().company,
      at: order.updatedAt,
      detail: fields.eventDetail || order.lastEvent?.detail || '',
    };
    delete order.eventLabel;
    delete order.eventActor;
    delete order.eventDetail;
  },

  failAction(message) {
    Utils.toast(message, 'error');
    return false;
  },

  async persistSupplierQualificationEvidence() {
    this.initialize();
    if (!App.isProviderRole()) return this.failAction('Seul le fournisseur peut déposer ses preuves de qualification.');
    this.workflow.qualification.verification = 'Preuves déposées · revue acheteur en attente';
    this.workflow.qualification.evidenceStatus = 'submitted';
    this.addWorkflowEvent('Preuves de qualification déposées', this.supplier.company, 'Certifications, capacité et engagement qualité transmis pour revue.');
    if (typeof API === 'undefined' || typeof SupabaseConfig === 'undefined' || !SupabaseConfig.isConfigured()) {
      Utils.toast('Preuves enregistrées dans le dossier démo.');
      return;
    }
    try {
      const result = await API.persistWorkflowSnapshot(this.workflow);
      if (result.persisted) {
        const session = await Auth.getSession();
        await API.upsertSupplierQualification(result.case.id, {
          supplierId: session.user.id,
          status: 'under_review',
          criteria: {
            certifications: this.workflow.qualification.certifications,
            capacity: this.workflow.qualification.capacity,
            deliveryRate: this.workflow.qualification.deliveryRate,
          },
          evidence: this.workflow.requiredDocuments || [],
          comments: 'Preuves déposées par le fournisseur depuis le dossier RFQ.',
        });
      }
      Utils.toast('Preuves de qualification transmises à l’acheteur.');
    } catch (error) {
      Utils.log('error', 'workflow.persist_supplier_qualification', {
        message: error?.message || String(error),
      });
      Utils.toast('Les preuves locales sont conservées, mais la synchronisation a échoué.', 'error');
    }
  },

  qualificationBadges(entity = {}) {
    const badges = [];
    const certifications = Array.isArray(entity.certifications) ? entity.certifications : (entity.certif ? [entity.certif] : []);
    if (entity.certified || certifications.length) badges.push(`Certification${certifications.length > 1 ? 's' : ''} : ${certifications.join(', ')}`);
    if (entity.capacity || entity.volume) badges.push(`Capacité : ${entity.capacity || entity.volume}`);
    if (entity.deliveryRate) badges.push(`Livraison : ${entity.deliveryRate}`);
    if (entity.verification || entity.verified) badges.push(entity.verification || 'Profil vérifié');
    return badges.length ? badges : ['Qualification à compléter'];
  },

  switchRole(role) {
    App.state.role = role;
    App.buildShell();
    Router.navigate('dashboard');
    Utils.toast(`Vue ${App.roleLabel(role).toLowerCase()} activée`, 'info');
  },

  nextId(prefix, collection) {
    return `${prefix}-${collection.length + 1}-${Date.now()}`;
  },

  feasibility(need, capacity) {
    return CapacityFeasibility.evaluate(need || {}, capacity || {});
  },

  pilotKpis() {
    const needs = DB.productionNeeds || [];
    const evaluations = needs.flatMap(need => (DB.capacities || []).map(capacity => this.feasibility(need, capacity)));
    const qualified = needs.filter(need => need.process && need.material && (need.quantityTotal || need.quantity) && (need.tolerance || need.toleranceMm)).length;
    const compatible = evaluations.filter(result => result.status === 'compatible').length;
    const consultations = needs.filter(need => (DB.capacityProposals || []).filter(proposal => String(proposal.needId) === String(need.id) && proposal.status !== 'withdrawn').length >= 2).length;
    const awarded = needs.filter(need => need.status === 'retenue' || (DB.capacityProposals || []).some(proposal => String(proposal.needId) === String(need.id) && proposal.status === 'accepted')).length;
    return { qualified, compatible, consultations, conversionRate: needs.length ? Math.round(awarded / needs.length * 100) : 0 };
  },

  consultationContext(item, type, index = 0) {
    const prefix = type === 'mission' ? 'MIS' : 'RFQ';
    const fallbackId = `${prefix}-DEMO-${String(index + 1).padStart(3, '0')}`;
    item.consultationContext ||= {
      id: fallbackId,
      status: 'published',
      nextAction: type === 'mission' ? 'Qualifier les réponses et cadrer les livrables' : 'Qualifier les réponses et confirmer le besoin',
      closingAt: item.deadline || null,
    };
    item.consultationContext.id ||= fallbackId;
    item.consultationContext.status ||= 'published';
    item.consultationContext.nextAction ||= type === 'mission' ? 'Qualifier les réponses et cadrer les livrables' : 'Qualifier les réponses et confirmer le besoin';
    item.consultationContext.closingAt ??= item.deadline || null;
    return item.consultationContext;
  },

  consultations(role = App.state.role) {
    this.initialize();
    const items = [];
    const add = (item, type, index) => {
      const context = this.consultationContext(item, type, index);
      const proposals = type === 'mission'
        ? (DB.missionRequests || []).filter(proposal => String(proposal.missionId) === String(item.id) && proposal.amount !== undefined)
        : (DB.capacityProposals || []).filter(proposal => String(proposal.needId) === String(item.id));
      const accepted = proposals.some(proposal => proposal.status === 'accepted') || ['awarded', 'in_progress', 'completed'].includes(item.status);
      const submitted = proposals.some(proposal => proposal.status === 'submitted');
      let state;
      if (['supplier', 'expert'].includes(role)) {
        state = accepted ? (item.status === 'in_progress' ? 'execution' : item.status === 'completed' ? 'closed' : 'retained') : submitted ? 'sent' : 'todo';
      } else {
        state = item.status === 'completed' || context.status === 'closed' ? 'closed' : item.status === 'in_progress' ? 'execution' : accepted ? 'selected' : submitted ? 'compare' : 'published';
      }
      const stateLabels = ['supplier', 'expert'].includes(role)
        ? { todo: 'À traiter', sent: 'Propositions envoyées', retained: 'Retenues', execution: 'Production / exécution', closed: 'Clôturées' }
        : { published: 'Publiées', compare: 'Réponses à comparer', selected: 'Retenues / à formaliser', execution: 'Engagées', closed: 'Clôturées' };
      const nextAction = ['supplier', 'expert'].includes(role)
        ? (accepted ? (item.status === 'in_progress' ? 'Suivre l’exécution et déposer les preuves' : 'Attendre la formalisation') : submitted ? 'Suivre la décision de l’acheteur' : context.nextAction)
        : (accepted ? 'Formaliser la commande et le planning' : submitted ? 'Comparer prix, délai et qualification' : context.nextAction);
      items.push({
        id: `${type}-${item.id}`,
        sourceType: type,
        sourceId: item.id,
        reference: context.id,
        title: item.title,
        typeLabel: type === 'mission' ? 'Expertise' : 'Production',
        state,
        stateLabel: stateLabels[state] || 'À traiter',
        deadline: item.deadline || 'À définir',
        sla: type === 'mission' ? 'Réponse sous 48 h' : 'Réponse avant échéance',
        responses: proposals.length || Number(item.proposals || 0),
        nextAction,
        qualification: type === 'mission' ? (item.acceptanceCriteria ? 'Livrables cadrés' : 'Qualification à compléter') : (item.material && item.process ? 'Besoin qualifié' : 'Qualification à compléter'),
        pilotState: item.status || (submitted ? 'proposition reçue' : 'à qualifier'),
        caseId: context.caseId || null,
        caseStatus: context.status || 'published',
        caseNextAction: context.nextAction || nextAction,
        closingAt: context.closingAt || item.deadline || null,
      });
    };
    (DB.productionNeeds || []).forEach((item, index) => add(item, 'production', index));
    (DB.missions || []).forEach((item, index) => add(item, 'mission', index));
    const workflow = this.workflow;
    if (workflow && (App.state.demoMode || workflow.persistenceId)
      && !items.some(item => item.reference === workflow.reference)) {
      const proposalCount = (workflow.proposals || []).length;
      const submitted = (workflow.proposals || []).some(proposal => proposal.status === 'submitted') || workflow.quote?.status === 'submitted';
      const accepted = workflow.quote?.status === 'accepted' || ['confirmed', 'in_production', 'quality_control', 'shipped', 'delivered'].includes(workflow.order?.status);
      const executing = ['confirmed', 'in_production', 'quality_control', 'shipped'].includes(workflow.order?.status);
      const state = ['supplier', 'expert'].includes(role)
        ? (workflow.order?.status === 'in_production' ? 'execution' : accepted ? 'retained' : submitted ? 'sent' : 'todo')
        : (workflow.order?.status === 'delivered' ? 'closed' : executing ? 'execution' : accepted ? 'selected' : submitted ? 'compare' : 'published');
      items.unshift({
        id: 'workflow-demo',
        sourceType: 'workflow',
        sourceId: workflow.id,
        reference: workflow.reference,
        title: workflow.title,
        typeLabel: 'Production',
        state,
        stateLabel: ['supplier', 'expert'].includes(role)
          ? ({ todo: 'À traiter', sent: 'Propositions envoyées', retained: 'Retenues', execution: 'Production / exécution' }[state] || 'Clôturées')
          : ({ published: 'Publiées', compare: 'Réponses à comparer', selected: 'Retenues / à formaliser', closed: 'Clôturées' }[state] || 'Engagées'),
        deadline: workflow.dueAt || workflow.closingAt || 'À définir',
        sla: `Clôture ${workflow.closingAt || 'à définir'}`,
        responses: proposalCount,
        nextAction: ['supplier', 'expert'].includes(role) ? (workflow.nextAction?.supplier || 'Ouvrir le dossier fournisseur') : (workflow.nextAction?.buyer || 'Ouvrir le dossier acheteur'),
        qualification: workflow.qualification?.verification || 'Qualification en cours',
        caseId: workflow.id,
        caseStatus: workflow.status,
        caseNextAction: workflow.nextAction?.[role] || 'Ouvrir le dossier',
        closingAt: workflow.closingAt || null,
      });
    }
    return items;
  },

  dashboardTasks(role = App.state.role, workflowOverride = null) {
    this.initialize();
    const tasks = [];
    const workflow = workflowOverride || this.workflow;
    const needsAction = workflowOverride
      ? Boolean(
        workflow.dispute?.status === 'open'
        || (workflow.quote?.status === 'pending' && ['supplier', 'expert'].includes(role))
        || (workflow.quote?.status === 'submitted' && role === 'buyer')
        || (['confirmed', 'in_production'].includes(workflow.order?.status) && ['supplier', 'expert'].includes(role))
        || (workflow.order?.status === 'quality_control'
          && (workflow.quality?.status === 'submitted' ? role === 'buyer' : ['supplier', 'expert'].includes(role)))
        || (workflow.order?.status === 'shipped' && role === 'buyer')
      )
      : this.workflowNeedsAction(role);
    if (needsAction) {
      tasks.push({
        key: `workflow:${workflow.id}`,
        title: role === 'buyer' ? `Traiter le dossier ${workflow.reference}` : `Traiter la commande ${workflow.order?.reference || workflow.reference}`,
        detail: workflow.nextAction?.[role] || 'Ouvrir le dossier industriel',
        route: 'workflow',
        label: 'Ouvrir',
      });
    }
    const orders = (DB.orders || []).filter(order =>
      workflowOverride || !['supplier', 'expert'].includes(role) ? true : order.demoSupplierId === this.supplier.id
    );
    const actionableOrders = orders.filter(order => {
      const status = order.status;
      return role === 'buyer'
        ? ['pending', 'quality_control', 'shipped', 'progress', 'disputed'].includes(status) || order.risk === 'high'
        : ['pending', 'accepted', 'confirmed', 'in_production', 'quality_control'].includes(status) || order.risk === 'high';
    });
    if (actionableOrders.length) {
      tasks.push({
        key: `orders:${role}`,
        title: role === 'buyer' ? 'Suivre les échéances d’exécution' : 'Préparer les preuves de production et qualité',
        detail: `${actionableOrders.length} commande${actionableOrders.length > 1 ? 's' : ''} nécessite${actionableOrders.length > 1 ? 'nt' : ''} une action`,
        route: 'orders',
        label: 'Consulter',
      });
    }
    const openInvoices = (DB.invoices || []).filter(invoice => !['paid', 'payée', 'settled'].includes(String(invoice.status || '').toLowerCase()));
    if (openInvoices.length) {
      tasks.push({
        key: `invoices:${role}`,
        title: role === 'buyer' ? 'Contrôler les documents financiers' : 'Émettre ou suivre les factures',
        detail: `${openInvoices.length} facture${openInvoices.length > 1 ? 's' : ''} à traiter`,
        route: 'invoices',
        label: 'Vérifier',
      });
    }
    return tasks;
  },

  openConsultation(id) {
    const consultation = this.consultations().find(item => item.id === id);
    if (!consultation) return this.failAction('Consultation introuvable.');
    if (consultation.sourceType === 'workflow' || consultation.caseId === this.workflow?.id) {
      Router.navigate('workflow', { caseId: consultation.caseId || this.workflow.id });
      return;
    }
    if (consultation.sourceType === 'production' && DB.productionNeeds.some(item => String(item.id) === String(consultation.sourceId))) {
      Router.navigate('capacity');
      setTimeout(() => CapacityView.showNeedDetail(consultation.sourceId), 0);
      return;
    }
    if (consultation.sourceType === 'mission' && DB.missions.some(item => String(item.id) === String(consultation.sourceId))) {
      Router.navigate('expertise');
      setTimeout(() => ExpertiseView.showMissionModal(consultation.sourceId), 0);
      return;
    }
    Utils.toast('Dossier métier non disponible pour cette consultation.', 'info');
  },

  openConsultationWorkspace(type, sourceId) {
    try {
      this.initialize();
      Utils.closeModal('modal-contact');
      const view = type === 'mission' ? 'expertise' : 'capacity';
      const viewObject = type === 'mission' ? ExpertiseView : CapacityView;
      Router.navigate(view);
      setTimeout(() => {
        viewObject.showTab('consultations');
        const consultationId = `${type === 'mission' ? 'mission' : 'production'}-${sourceId}`;
        viewObject.focusConsultation?.(consultationId);
      }, 0);
    } catch (error) {
      Utils.log('error', 'workflow.open_consultation', {
        message: error?.message || String(error),
      });
      Utils.toast('Impossible d’ouvrir le dossier. Ouvrez le Centre de suivi depuis le menu.', 'error');
    }
  },

  getConversation(subject) {
    this.initialize();
    let conversation = DB.conversations.find(item => item.subject === subject);
    if (!conversation) {
      conversation = {
        id: this.nextId('conv', DB.conversations),
        participants: [this.buyer.id, this.supplier.id],
        subject,
        updatedAt: new Date().toISOString(),
      };
      DB.conversations.unshift(conversation);
    }
    return conversation;
  },

  sendMessage({ subject, body, senderId = this.account().id }) {
    const text = String(body || '').trim();
    if (!text) return false;
    const conversation = this.getConversation(subject || 'Conversation Fabric’alliance');
    DB.messages.push({
      id: this.nextId('msg', DB.messages),
      conversationId: conversation.id,
      senderId,
      body: text,
      createdAt: new Date().toISOString(),
    });
    conversation.updatedAt = new Date().toISOString();
    return conversation;
  },

  requestCapacity(capacity, body) {
    const subject = `Demande de capacité — ${capacity.title}`;
    this.sendMessage({
      subject,
      body: body || `Bonjour, nous souhaitons échanger sur votre capacité « ${capacity.title} ».`,
      senderId: this.buyer.id,
    });
    Utils.toast('Demande transmise au fournisseur');
  },

  requestProductQuote(listing, details = {}) {
    this.initialize();
    const quantity = Number(details.quantity || 1);
    this.sendMessage({
      subject: `RFQ produit — ${listing.title}`,
      body: `Demande de devis pour ${quantity} ${listing.unit || 'unités'}. Livraison souhaitée : ${details.deliveryDate || 'à définir'}. Contraintes : ${details.requirements || 'à préciser'}.`,
      senderId: this.buyer.id,
    });
    Utils.toast('Demande de devis envoyée au fournisseur');
  },

  submitCapacityProposal(need, details = {}) {
    this.initialize();
    const proposal = {
      id: this.nextId('proposal', DB.capacityProposals),
      needId: need.id,
      supplierId: this.supplier.id,
      status: 'submitted',
      amount: Number(details.amount || need.budgetVal || 0),
      lotPrice: Number(details.lotPrice || 0),
      leadTime: details.leadTime || 'À confirmer',
      firstLotLeadTime: details.firstLotLeadTime || details.leadTime || 'À confirmer',
      qualityCommitment: details.qualityCommitment || 'Contrôle dimensionnel avant expédition',
      technicalReservations: details.technicalReservations || '',
      qualificationDocuments: details.qualificationDocuments || [],
      createdAt: new Date().toISOString(),
    };
    DB.capacityProposals.unshift(proposal);
    need.proposals = (need.proposals || 0) + 1;
    this.sendMessage({
      subject: `Proposition de capacité — ${need.title}`,
      body: `Proposition de ${proposal.amount.toLocaleString('fr-FR')} € HT, délai ${proposal.leadTime}. ${proposal.qualityCommitment}.`,
      senderId: this.supplier.id,
    });
    Utils.toast('Proposition envoyée à l’acheteur');
    return proposal;
  },

  acceptCapacityProposal(proposalId) {
    this.initialize();
    if (App.state.role !== 'buyer') return this.failAction('Seul l’acheteur peut retenir une proposition.');
    const proposal = DB.capacityProposals.find(item => item.id === proposalId);
    if (!proposal || proposal.status !== 'submitted') return this.failAction('Cette proposition n’est plus disponible.');
    proposal.status = 'accepted';
    const need = DB.productionNeeds.find(item => item.id === proposal.needId);
    if (need) need.status = 'retenue';
    this.sendMessage({
      subject: `Proposition de capacité — ${need?.title || 'besoin'}`,
      body: `Votre proposition a été acceptée. Prochaine étape : formaliser le bon de commande et le planning de production.`,
      senderId: this.buyer.id,
    });
    Utils.toast('Proposition acceptée — dossier à formaliser');
  },

  updateCapacityAvailability(capacityId, availability) {
    this.initialize();
    const capacity = DB.capacities.find(item => String(item.id) === String(capacityId));
    if (!capacity) return;
    capacity.availability = availability;
    capacity.availText = {
      high: 'Disponible immédiatement',
      medium: 'Disponible sous 2 semaines',
      low: 'Disponible sous 3 semaines',
    }[availability] || capacity.availText;
    Utils.toast('Disponibilité mise à jour');
  },

  requestExpert(expert, body) {
    this.initialize();
    DB.missionRequests.unshift({
      id: this.nextId('mission', DB.missionRequests),
      expertId: expert.id,
      buyerId: this.buyer.id,
      status: 'requested',
      deliverables: 'Cadrage à confirmer lors de l’appel découverte',
      budget: expert.rate * 3,
      createdAt: new Date().toISOString(),
    });
    this.sendMessage({
      subject: `Mission expertise — ${expert.name}`,
      body: body || `Bonjour, nous souhaitons échanger sur une mission avec ${expert.name}.`,
      senderId: this.buyer.id,
    });
    Utils.toast('Demande de mission envoyée');
  },

  submitMissionProposal(mission, details = {}) {
    this.initialize();
    const actor = App.state.role === 'expert' ? this.expert : this.supplier;
    const proposal = {
      id: this.nextId('mission-proposal', DB.missionRequests),
      missionId: mission.id,
      expertId: actor.id,
      status: 'submitted',
      amount: Number(details.amount || mission.budgetVal || 0),
      duration: details.duration || 'À confirmer',
      details: {
        approach: details.approach || 'Méthode à cadrer',
        milestones: details.milestones || 'Jalons à cadrer',
        deliverables: details.deliverables || mission.deliverables || 'Livrables à cadrer',
      },
      approach: details.approach || 'Méthode à cadrer',
      milestones: details.milestones || 'Jalons à cadrer',
      deliverables: details.deliverables || mission.deliverables || 'Livrables à cadrer',
      createdAt: new Date().toISOString(),
    };
    DB.missionRequests.unshift(proposal);
    mission.proposals = (mission.proposals || 0) + 1;
    this.sendMessage({
      subject: `Mission expertise — ${mission.title}`,
      body: `Proposition de ${proposal.amount.toLocaleString('fr-FR')} € HT sur ${proposal.duration}. Livrables : ${proposal.deliverables}`,
      senderId: actor.id,
    });
    Utils.toast('Proposition d’expertise envoyée');
    return proposal;
  },

  acceptMissionProposal(proposalId) {
    this.initialize();
    const proposal = DB.missionRequests.find(item => item.id === proposalId);
    if (!proposal || proposal.status !== 'submitted') return;
    proposal.status = 'accepted';
    const mission = DB.missions.find(item => String(item.id) === String(proposal.missionId));
    if (mission) {
      mission.status = 'in_progress';
      const total = Number(proposal.amount || 0);
      const commission = Math.round(total * 0.17 * 100) / 100;
      const contract = {
        id: this.nextId('expert-contract', DB.expertContracts),
        missionId: mission.id,
        proposalId: proposal.id,
        buyerId: this.buyer.id,
        expertId: proposal.expertId,
        status: 'pending_signature',
        total,
        commission,
        net: Math.round((total - commission) * 100) / 100,
        version: 'expertise-pilot-1.0',
        legalStatus: 'Cadre neutre à valider',
        milestones: [{
          id: this.nextId('expert-milestone', DB.expertContracts),
          sequence: 1,
          title: 'Livrables contractuels',
          amount: total,
          status: 'planned',
          dueAt: mission.deadline,
          deliverables: {
            expected: mission.deliverables,
            successMetrics: mission.successMetrics,
          },
        }],
      };
      DB.expertContracts.push(contract);
      proposal.contractId = contract.id;
      mission.contractId = contract.id;
    }
    this.sendMessage({
      subject: `Mission expertise — ${mission?.title || 'mission'}`,
      body: `La proposition a été acceptée. Prochaine étape : valider le cadrage, les jalons et les livrables.`,
      senderId: this.buyer.id,
    });
    Utils.toast('Proposition d’expertise acceptée');
  },

  updateOrder(order, status) {
    this.initialize();
    const target = order?.__raw || order;
    const role = App.state.role;
    const allowed = {
      accepted: ['supplier', 'expert'].includes(role) ? ['pending'] : ['pending'],
      shipped: ['accepted', 'confirmed'],
      delivered: ['shipped', 'progress'],
      disputed: ['shipped', 'progress', 'delivered', 'done'],
    };
    if (!target) return this.failAction('Commande introuvable.');
    if (status === 'accepted' && !['buyer', 'supplier'].includes(role)) return this.failAction('Rôle non autorisé pour accepter cette commande.');
    if (['delivered', 'disputed'].includes(status) && role !== 'buyer') return this.failAction('Seul l’acheteur peut réceptionner ou ouvrir un litige.');
    if (['shipped'].includes(status) && !['supplier', 'expert'].includes(role)) return this.failAction('Seul le fournisseur peut expédier la commande.');
    if (status === 'shipped' && (target.workflowId === this.workflow.id || target.caseId === this.workflow.id)) {
      return this.failAction('Cette commande doit suivre le workflow industriel : production puis approbation qualité avant expédition.');
    }
    if (!allowed[status]?.includes(target.status)) return this.failAction(`Action bloquée : une commande « ${target.status} » ne peut pas devenir « ${status} ».`);
    target.status = status;
    target.updatedAt = new Date().toISOString();
    target.lastEvent = {
      label: status === 'accepted' ? 'Commande engagée' : status === 'shipped' ? 'Commande expédiée' : status === 'delivered' ? 'Réception confirmée' : 'Litige ouvert',
      actor: ['supplier', 'expert'].includes(role) ? this.supplier.company : this.buyer.company,
      at: target.updatedAt,
    };
    target.nextAction = typeof OrdersModel !== 'undefined' ? OrdersModel.defaultNextAction(status) : target.nextAction;
    target.risk = status === 'disputed' ? 'high' : target.risk;
    if (status === 'shipped') {
      this.sendMessage({
        subject: `Commande ${order.ref || order.reference}`,
        body: `Votre commande ${order.ref || order.reference} a été expédiée.`,
        senderId: this.supplier.id,
      });
    }
    if (status === 'delivered') this.sendMessage({ subject: `Commande ${order.ref || order.reference}`, body: `La réception de ${order.ref || order.reference} a été confirmée.`, senderId: this.buyer.id });
    if (status === 'disputed') this.sendMessage({ subject: `Litige ${order.ref || order.reference}`, body: 'Un litige a été ouvert sur cette commande et nécessite vos justificatifs.', senderId: this.buyer.id });
    Utils.toast(status === 'accepted' ? 'Commande engagée' : status === 'shipped' ? 'Commande expédiée' : status === 'delivered' ? 'Réception confirmée' : 'Litige ouvert', status === 'disputed' ? 'error' : 'success');
    return true;
  },

  createInvoice(order) {
    this.initialize();
    if (!App.isProviderRole()) return this.failAction('Action bloquée : seul le fournisseur peut émettre une facture.');
    if (!order || !['shipped', 'delivered', 'done'].includes(order.status)) return this.failAction('Action bloquée : la facture est disponible après expédition.');
    const orderRef = order.ref || order.reference;
    const existing = DB.invoices.find(invoice => invoice.orderRef === orderRef);
    if (existing) return existing;
    const amount = Number(order.gmv ?? order.amount ?? (order.gmv_cents || 0) / 100);
    const invoice = {
      id: `FAC-${String(DB.invoices.length + 1).padStart(4, '0')}`,
      orderRef,
      supplier: this.supplier.company,
      buyer: this.buyer.company,
      amount,
      netAmount: Math.round(amount * 0.83 * 100) / 100,
      vatRate: 20,
      vatAmount: Math.round(amount * 0.20 * 100) / 100,
      paymentTerms: 'Paiement sécurisé à la réception',
      status: 'issued',
      dueAt: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      issuedAt: new Date().toISOString().slice(0, 10),
    };
    DB.invoices.unshift(invoice);
    const target = order.__raw || order;
    target.invoiceRef = invoice.id;
    target.invoice = { reference: invoice.id, status: invoice.status };
    target.lastEvent = {
      label: 'Facture émise',
      actor: this.supplier.company,
      at: new Date().toISOString(),
    };
    if (this.workflow && (order.ref === this.workflow.order.reference || order.reference === this.workflow.order.reference)) {
      this.workflow.invoiceRef = invoice.id;
      this.addWorkflowEvent('Facture émise', this.supplier.company, `${invoice.id} · ${Utils.fmtPrice(invoice.amount)}`);
    }
    this.sendMessage({
      subject: `Facture ${invoice.id}`,
      body: `La facture ${invoice.id} de ${Utils.fmtPrice(invoice.amount)} est disponible pour la commande ${orderRef}.`,
      senderId: this.supplier.id,
    });
    return invoice;
  },

  submitWorkflowQuote() {
    this.initialize();
    if (!App.isProviderRole()) return this.failAction('Seul le fournisseur peut envoyer une proposition.');
    if (this.workflow.quote.status !== 'pending') return this.failAction('Cette consultation ne peut plus recevoir de proposition.');
    this.workflow.quote.status = 'submitted';
    this.workflow.status = 'comparison';
    this.workflow.proposals = [{
      id: 'proposal-demo-rfq',
      participantId: this.supplier.id,
      supplier: this.supplier.company,
      amount: this.workflow.quote.amount,
      leadTime: this.workflow.quote.leadTime,
      quality: this.workflow.quote.note,
      status: 'submitted',
      version: this.workflow.quote.version,
      requiredDocuments: this.workflow.quote.requiredDocuments,
      capacityCommitment: this.workflow.quote.capacityCommitment,
      qualityCommitment: this.workflow.quote.qualityCommitment,
      qualification: this.workflow.qualification,
    }];
    this.workflow.decision = { shortlist: [], selectedProposalId: null, reason: null };
    this.addWorkflowEvent('Proposition soumise', this.supplier.company, `${this.workflow.quote.amount.toLocaleString('fr-FR')} € HT · ${this.workflow.quote.leadTime}`);
    this.workflow.updatedAt = new Date().toISOString();
    Utils.toast('Devis envoyé à l’acheteur');
  },

  acceptWorkflowQuote() {
    this.initialize();
    if (App.state.role !== 'buyer') return this.failAction('Seul l’acheteur peut retenir une proposition.');
    if (this.workflow.quote.status !== 'submitted') return this.failAction('Aucune proposition soumise n’est disponible pour sélection.');
    const selected = this.workflow.proposals.find(proposal => proposal.status === 'submitted');
    if (!selected) return this.failAction('Sélection impossible : proposition introuvable.');
    const existingOrder = (DB.orders || []).find(order =>
      order.workflowId === this.workflow.id ||
      order.caseId === this.workflow.id ||
      order.reference === this.workflow.order?.reference
    );
    if (existingOrder) {
      this.workflow.order = {
        reference: existingOrder.reference || existingOrder.ref,
        status: existingOrder.status || 'confirmed',
        tracking: existingOrder.tracking || null,
        dueAt: existingOrder.plannedAt || this.workflow.dueAt,
        amount: existingOrder.amount,
        paymentTerms: existingOrder.paymentTerms,
      };
      return this.failAction(`Le bon de commande ${existingOrder.reference || existingOrder.ref} existe déjà.`);
    }
    this.workflow.decision = {
      shortlist: this.workflow.proposals.map(proposal => proposal.id),
      selectedProposalId: selected.id,
      reason: 'Meilleur équilibre prix (40%), délai (30%) et qualité (30%) pour le besoin Rev C.',
    };
    selected.status = 'accepted';
    this.workflow.proposals
      .filter(proposal => proposal.id !== selected.id && proposal.status === 'submitted')
      .forEach(proposal => { proposal.status = 'rejected'; });
    this.workflow.quote.status = 'accepted';
    this.workflow.status = 'selected';
    const orderReference = `BC-2026-${String((DB.orders || []).length + 1).padStart(3, '0')}`;
    const now = new Date().toISOString();
    const quantity = Number(this.workflow.need.quantity?.match?.(/\d[\d\s]*/)?.[0]?.replace(/\s/g, '') || 500);
    const order = {
      id: `order-${this.workflow.id}`,
      reference: orderReference,
      ref: orderReference,
      workflowId: this.workflow.id,
      caseId: this.workflow.id,
      dossierRef: this.workflow.reference,
      proposalId: selected.id,
      status: 'confirmed',
      role: 'buyer',
      demoSupplierId: selected.participantId || this.supplier.id,
      supplier: { company: selected.supplier || this.workflow.supplier },
      buyer: { company: this.workflow.buyer },
      product: this.workflow.title,
      quantity,
      unit: 'pièces',
      amount: Number(selected.amount || this.workflow.quote.amount || 0),
      currency: 'EUR',
      lines: [{
        product: this.workflow.title,
        quantity,
        unit: 'pièces',
        amount: Number(selected.amount || this.workflow.quote.amount || 0),
      }],
      plannedAt: this.workflow.dueAt,
      paymentTerms: 'Paiement à 30 jours après réception',
      deliveryAddress: 'Site Ateliers du Nord · Lille',
      qualityEvidence: { status: 'pending', documents: [] },
      milestones: [
        { key: 'validation', label: 'Validation commande', status: 'done', plannedAt: now.slice(0, 10) },
        { key: 'production', label: 'Production', status: 'current', plannedAt: this.workflow.dueAt },
        { key: 'shipping', label: 'Expédition / réception', status: 'pending', plannedAt: this.workflow.dueAt },
        { key: 'closure', label: 'Clôture', status: 'pending', plannedAt: null },
      ],
      lastEvent: {
        label: 'Bon de commande créé',
        actor: this.buyer.company,
        at: now,
        detail: `${this.workflow.reference} · proposition ${selected.version || 'V1'} retenue`,
      },
      nextAction: 'Attendre l’engagement fournisseur',
      updatedAt: now,
    };
    DB.orders.unshift(order);
    this.workflow.order = {
      reference: orderReference,
      status: 'confirmed',
      tracking: null,
      dueAt: this.workflow.dueAt,
      amount: order.amount,
      paymentTerms: order.paymentTerms,
    };
    this.workflow.nextAction = { buyer: 'Suivre l’engagement fournisseur', supplier: 'Confirmer le lancement en production' };
    this.addWorkflowEvent('Bon de commande créé', this.buyer.company, `${orderReference} · ${Utils.fmtPrice(order.amount)} · échéance ${this.workflow.dueAt}`);
    this.workflow.updatedAt = now;
    this.sendMessage({
      subject: `Bon de commande ${orderReference}`,
      body: `La proposition ${selected.version || 'V1'} a été retenue. Le bon de commande ${orderReference} de ${Utils.fmtPrice(order.amount)} est disponible dans votre espace.`,
      senderId: this.buyer.id,
    });
    Utils.toast(`${orderReference} créé — commande ajoutée à Mes commandes`);
  },

  startWorkflowProduction() {
    this.initialize();
    if (!App.isProviderRole()) return this.failAction('Seul le fournisseur peut engager la production.');
    if (this.workflow.order.status !== 'confirmed') return this.failAction('La commande doit être confirmée avant l’engagement.');
    this.workflow.order.status = 'in_production';
    this.workflow.status = 'production';
    this.workflow.nextAction = { buyer: 'Suivre la production', supplier: 'Déposer le contrôle qualité' };
    this.addWorkflowEvent('Production engagée', this.supplier.company, 'Délai contractuel : 6 semaines');
    this.workflow.updatedAt = new Date().toISOString();
    this.syncWorkflowOrder('in_production', { eventLabel: 'Production engagée', eventActor: this.supplier.company, eventDetail: 'Délai contractuel : 6 semaines' });
    Utils.toast('Commande passée en production');
  },

  submitWorkflowQuality() {
    this.initialize();
    if (!App.isProviderRole()) return this.failAction('Seul le fournisseur peut déposer le contrôle qualité.');
    if (this.workflow.order.status !== 'in_production') return this.failAction('Le contrôle qualité sera disponible après l’engagement de production.');
    this.workflow.quality = {
      status: 'submitted',
      result: 'à vérifier',
      report: 'Rapport dimensionnel — 12 points contrôlés, 0 non-conformité.',
      documents: ['Rapport-dimensionnel-FAI.pdf', 'Certificat-matiere-3.1.pdf'],
    };
    this.workflow.order.status = 'quality_control';
    this.workflow.status = 'quality';
    this.workflow.nextAction = { buyer: 'Examiner et approuver les preuves qualité', supplier: 'Attendre la validation qualité de l’acheteur' };
    this.addWorkflowEvent('Contrôle qualité déposé', this.supplier.company, this.workflow.quality.report);
    this.workflow.updatedAt = new Date().toISOString();
    this.syncWorkflowOrder('quality_control', { qualityEvidence: { status: 'submitted', documents: this.workflow.quality.documents }, eventLabel: 'Contrôle qualité déposé', eventActor: this.supplier.company, eventDetail: this.workflow.quality.report });
    this._lastWorkflowPersistence = Promise.all([
      this._lastWorkflowPersistence || Promise.resolve(),
      this.persistQualityInspection(),
    ]);
    Utils.toast('Contrôle qualité soumis à l’acheteur');
  },

  async persistQualityInspection() {
    if (typeof API === 'undefined' || typeof SupabaseConfig === 'undefined' || !SupabaseConfig.isConfigured()) return;
    try {
      const result = await API.persistWorkflowSnapshot(this.workflow);
      if (!result.persisted) return;
      await API.createQualityInspection(result.case.id, {
        inspectionType: 'final',
        status: 'submitted',
        plan: { reference: this.workflow.needVersion, requirements: this.workflow.need?.requirements },
        measurements: [{ label: 'Contrôle dimensionnel', result: this.workflow.quality.report }],
        evidence: this.workflow.quality.documents,
        result: this.workflow.quality.report,
      });
    } catch (error) {
      Utils.log('error', 'workflow.persist_quality_inspection', { message: error?.message || String(error) });
      Utils.toast('Le contrôle est enregistré localement, mais sa synchronisation a échoué.', 'error');
    }
  },

  approveWorkflowQuality() {
    this.initialize();
    if (App.state.role !== 'buyer') return this.failAction('Seul l’acheteur peut approuver les preuves qualité.');
    if (this.workflow.order.status !== 'quality_control' || this.workflow.quality.status !== 'submitted') return this.failAction('Aucune preuve qualité n’est en attente d’approbation.');
    this.workflow.quality.status = 'approved';
    this.workflow.quality.result = 'conforme';
    this.workflow.nextAction = { buyer: 'Suivre l’expédition', supplier: 'Expédier la commande' };
    this.addWorkflowEvent('Preuves qualité approuvées', this.buyer.company, 'Contrôle accepté sans réserve');
    this.workflow.updatedAt = new Date().toISOString();
    this.syncWorkflowOrder('quality_control', { qualityEvidence: { status: 'approved', documents: this.workflow.quality.documents }, eventLabel: 'Preuves qualité approuvées', eventActor: this.buyer.company, eventDetail: 'Contrôle accepté sans réserve' });
    Utils.toast('Contrôle qualité approuvé — expédition autorisée');
  },

  shipWorkflowOrder() {
    this.initialize();
    if (!App.isProviderRole()) return this.failAction('Seul le fournisseur peut expédier la commande.');
    if (this.workflow.order.status !== 'quality_control' || this.workflow.quality.status !== 'approved') return this.failAction('L’expédition est bloquée jusqu’à l’approbation qualité.');
    this.workflow.order.status = 'shipped';
    this.workflow.order.tracking = 'DHL-FR-2026001';
    this.workflow.status = 'reception';
    this.workflow.nextAction = { buyer: 'Confirmer la réception ou ouvrir un litige', supplier: 'Suivre la livraison et la facture' };
    this.addWorkflowEvent('Commande expédiée', this.supplier.company, `Suivi ${this.workflow.order.tracking}`);
    this.workflow.updatedAt = new Date().toISOString();
    this.syncWorkflowOrder('shipped', { tracking: this.workflow.order.tracking, shipping: { status: 'in_transit', tracking: this.workflow.order.tracking }, eventLabel: 'Commande expédiée', eventActor: this.supplier.company, eventDetail: `Suivi ${this.workflow.order.tracking}` });
    Utils.toast('Commande expédiée');
  },

  confirmWorkflowDelivery() {
    this.initialize();
    if (App.state.role !== 'buyer') return this.failAction('Seul l’acheteur peut confirmer la réception.');
    if (this.workflow.order.status !== 'shipped') return this.failAction('La réception sera disponible après expédition.');
    this.workflow.order.status = 'delivered';
    this.workflow.status = 'closed';
    this.workflow.nextAction = { buyer: 'Évaluer la prestation', supplier: 'Émettre la facture finale' };
    this.addWorkflowEvent('Réception acceptée', this.buyer.company, 'Dossier clôturé sans réserve');
    this.workflow.updatedAt = new Date().toISOString();
    this.syncWorkflowOrder('delivered', { actualAt: this.workflow.updatedAt, shipping: { status: 'delivered', tracking: this.workflow.order.tracking }, eventLabel: 'Réception acceptée', eventActor: this.buyer.company, eventDetail: 'Dossier clôturé sans réserve' });
    Utils.toast('Livraison confirmée — dossier clôturé');
  },

  openWorkflowDispute() {
    this.initialize();
    if (App.state.role !== 'buyer') return this.failAction('Seul l’acheteur peut ouvrir un litige.');
    if (!['shipped', 'delivered'].includes(this.workflow.order.status)) return this.failAction('Un litige ne peut être ouvert qu’à la réception ou après expédition.');
    const reason = window.prompt('Motif du litige', 'Écart constaté à la réception');
    if (!reason?.trim()) return;
    this.workflow.dispute = {
      status: 'open',
      reason: reason.trim(),
    };
    this.workflow.order.status = 'disputed';
    this.workflow.status = 'disputed';
    this.workflow.nextAction = { buyer: 'Suivre la résolution du litige', supplier: 'Déposer les justificatifs demandés' };
    this.addWorkflowEvent('Litige ouvert', this.buyer.company, reason.trim());
    this.workflow.updatedAt = new Date().toISOString();
    this.syncWorkflowOrder('disputed', { risk: 'high', eventLabel: 'Litige ouvert', eventActor: this.buyer.company, eventDetail: reason.trim() });
    if (typeof API !== 'undefined' && typeof SupabaseConfig !== 'undefined' && SupabaseConfig.isConfigured()) {
      API.persistWorkflowNonconformity(this.workflow, reason.trim()).catch(error => {
        Utils.log('error', 'workflow.persist_nonconformity', { message: error?.message || String(error) });
        Utils.toast('Le litige local existe, mais sa non-conformité n’a pas été synchronisée.', 'error');
      });
    }
    Utils.toast('Litige ouvert et transmis au support', 'error');
  },
};
