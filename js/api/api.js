// js/api/api.js — Couche d'accès aux données (remplace js/data.js)
// Tous les appels Supabase sont ici. Les views appellent API.xxx()

const API = {

  // ════════════════════════════════════════
  // MARKETPLACE LISTINGS
  // ════════════════════════════════════════

  async getListings({ category, search, limit = 50, offset = 0 } = {}) {
    let query = sb
      .from("listings_with_supplier")
      .select("*")
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (category && category !== "all") query = query.eq("category", category);
    if (search) query = query.textSearch("title", search, { type: "websearch", config: "french" });

    const { data, error } = await query;
    if (error) throw error;
    return data;
  },

  async updateProfile({ firstName, lastName, company }) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour modifier le profil.");
    const { data, error } = await sb.from("profiles").update({
      first_name: firstName || null,
      last_name: lastName || null,
      company: company || null,
    }).eq("id", session.user.id).select().single();
    if (error) throw error;
    return data;
  },

  async getListing(id) {
    const { data, error } = await sb
      .from("listings_with_supplier")
      .select("*")
      .eq("id", id)
      .single();
    if (error) throw error;

    // NOTE: incrément via sb.rpc("increment") dans update est invalide.
    // Mode live: créer une RPC SQL dédiée (ex: increment_listing_view) et appeler sb.rpc().
    // Mode démo: on ne fait rien.

    return data;
  },

  async createListing(payload) {
    const session = await Auth.getSession();
    const { price, ...listing } = payload;
    const { data, error } = await sb.from("listings").insert({
      ...listing,
      supplier_id: session.user.id,
      price_cents: Math.round(Number(price || 0) * 100),
    }).select().single();
    if (error) throw error;
    return data;
  },

  async updateListing(id, updates) {
    const { data, error } = await sb.from("listings").update(updates).eq("id", id).select().single();
    if (error) throw error;
    return data;
  },

  async getMyListings({ limit = 50 } = {}) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour charger vos annonces.");
    const { data, error } = await sb
      .from("listings")
      .select("*, supplier:supplier_id(company, location)")
      .eq("supplier_id", session.user.id)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw error;
    return data;
  },

  // ════════════════════════════════════════
  // ORDERS
  // ════════════════════════════════════════

  async getOrders({ role = "buyer", status, limit = 20 } = {}) {
    const session = await Auth.getSession();
    const column = role === "buyer" ? "buyer_id" : "supplier_id";

    let query = sb
      .from("orders")
      .select(`*, listing:listing_id(title, emoji), buyer:buyer_id(company), supplier:supplier_id(company)`)
      .eq(column, session.user.id)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (status) query = query.eq("status", status);

    const { data, error } = await query;
    if (error) throw error;
    return data;
  },

  async updateOrderStatus(orderId, status) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour modifier une commande.");
    if (!orderId || !status) throw new Error("Commande et statut requis.");
    const allowed = ["pending", "accepted", "in_production", "quality_control", "shipped", "delivered", "disputed", "cancelled"];
    if (!allowed.includes(status)) throw new Error("Statut de commande invalide.");
    const { data, error } = await sb.functions.invoke("update-order-status", {
      body: { order_id: orderId, status },
    });
    if (error) throw error;
    return data;
  },

  async reserveCapacitySlot(slotId, units, { caseId = null, orderId = null } = {}) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour réserver une capacité.");
    if (!slotId || !Number.isInteger(Number(units)) || Number(units) <= 0) {
      throw new Error("Créneau et quantité de capacité requis.");
    }
    const { data, error } = await sb.rpc("create_capacity_reservation", {
      p_slot_id: slotId,
      p_units: Number(units),
      p_case_id: caseId,
      p_order_id: orderId,
    });
    if (error) throw error;
    return data;
  },

  async releaseCapacityReservation(reservationId) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour libérer une capacité.");
    if (!reservationId) throw new Error("Réservation requise.");
    const { data, error } = await sb.rpc("release_capacity_reservation", {
      p_reservation_id: reservationId,
    });
    if (error) throw error;
    return data;
  },

  async resolveOrderDispute({ orderId, outcome, refundCents = 0, penaltyCents = 0, reason }) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour arbitrer un litige.");
    if (!orderId || !outcome || !reason?.trim()) {
      throw new Error("Commande, décision et motif requis.");
    }
    const { data, error } = await sb.functions.invoke("resolve-dispute", {
      body: {
        order_id: orderId,
        outcome,
        refund_cents: Number(refundCents),
        penalty_cents: Number(penaltyCents),
        reason: reason.trim(),
      },
    });
    if (error) throw error;
    return data;
  },

  async applyRefund(adjustmentId) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour appliquer un remboursement.");
    if (!adjustmentId) throw new Error("Ajustement requis.");
    const { data, error } = await sb.functions.invoke("apply-refund", {
      body: { adjustment_id: adjustmentId },
    });
    if (error) throw error;
    return data;
  },

  async createOrder({ listingId, quantity, deliveryAddress }) {
    return StripeAPI.createPaymentIntent({
      listingId,
      quantity,
      deliveryAddress,
    });
  },

  async createOrderFromProposal({ caseId, proposalId, reference, quantity = 1, deliveryAddress = null }) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour créer une commande.");
    const { data, error } = await sb.functions.invoke("create-order-from-proposal", {
      body: {
        case_id: caseId,
        case_proposal_id: proposalId,
        reference,
        quantity,
        delivery_address: deliveryAddress,
      },
    });
    if (error) throw error;
    return data;
  },

  // ════════════════════════════════════════
  // INVOICES
  // ════════════════════════════════════════

  async getInvoices({ limit = 50 } = {}) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour charger vos factures.");
    const { data, error } = await sb
      .from("invoices")
      .select("*, order:order_id(reference), supplier:supplier_id(company), buyer:buyer_id(company)")
      .order("issued_at", { ascending: false })
      .limit(limit);
    if (error) throw error;
    return data;
  },

  async createInvoiceFromOrder(order) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour émettre une facture.");
    if (!order?.id) throw new Error("Commande Supabase requise pour émettre une facture.");
    if (order.invoice || order.invoiceRef) throw new Error("Cette commande possède déjà une facture.");
    const buyerId = order.buyer_id || order.buyer?.id || order.__raw?.buyer_id;
    if (!buyerId) throw new Error("Acheteur de la commande introuvable.");

    const amountCents = Number(order.gmv_cents ?? order.__raw?.gmv_cents ?? Math.round(Number(order.amount || order.gmv || 0) * 100));
    if (!Number.isFinite(amountCents) || amountCents < 0) throw new Error("Montant de commande invalide.");
    const netAmountCents = Math.round(amountCents / 1.2);
    const dueAt = new Date(Date.now() + 30 * 86400000).toISOString();
    const { data, error } = await sb.from("invoices").insert({
      number: `FAC-${Date.now()}`,
      order_id: order.id,
      supplier_id: session.user.id,
      buyer_id: buyerId,
      amount_cents: amountCents,
      net_amount_cents: netAmountCents,
      vat_rate: 20,
      vat_amount_cents: amountCents - netAmountCents,
      payment_terms: "Paiement sécurisé à la réception",
      status: "issued",
      due_at: dueAt,
    }).select().single();
    if (error) throw error;
    return data;
  },

  async signCommercialContract(contractId, { signatureMethod = "clickwrap", evidence = {} } = {}) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour signer un contrat.");
    if (!contractId) throw new Error("Contrat requis.");
    if (!["clickwrap", "qualified_provider"].includes(signatureMethod)) {
      throw new Error("Méthode de signature invalide.");
    }
    const { data, error } = await sb.rpc("sign_commercial_contract", {
      p_contract_id: contractId,
      p_signature_method: signatureMethod,
      p_evidence: evidence || {},
    });
    if (error) throw error;
    return data;
  },

  async resolveInvoiceTaxContext(invoiceId, {
    sellerCountry,
    buyerCountry,
    regime,
    vatRate,
    evidence = {},
  } = {}) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour qualifier la fiscalité.");
    if (!invoiceId || !sellerCountry || !buyerCountry || !regime) {
      throw new Error("Facture, pays et régime fiscal requis.");
    }
    const normalizedSellerCountry = sellerCountry.trim().toUpperCase();
    const normalizedBuyerCountry = buyerCountry.trim().toUpperCase();
    const numericVatRate = Number(vatRate);
    if (!Number.isFinite(numericVatRate) || numericVatRate < 0 || numericVatRate > 100) {
      throw new Error("Taux de TVA invalide.");
    }
    const { data, error } = await sb.rpc("resolve_invoice_tax_context", {
      p_invoice_id: invoiceId,
      p_seller_country: normalizedSellerCountry,
      p_buyer_country: normalizedBuyerCountry,
      p_regime: regime,
      p_vat_rate: numericVatRate,
      p_evidence: evidence || {},
    });
    if (error) throw error;
    return data;
  },

  // ════════════════════════════════════════
  // INDUSTRIAL CASES / RFQ WORKFLOW
  // ════════════════════════════════════════

  async getIndustrialCases({ status, limit = 50, includeDocuments = false } = {}) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour accéder aux dossiers.");

    let query = sb
      .from("industrial_cases")
      .select(`*, proposals:case_proposals(*), events:case_events(*, actor:actor_id(company,first_name,last_name))${includeDocuments ? ", documents:case_document_revisions(*)" : ""}`)
      .order("updated_at", { ascending: false })
      .limit(limit);
    if (status) query = query.eq("status", status);

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  },

  async getIndustrialCase(id) {
    const { data, error } = await sb
      .from("industrial_cases")
      .select("*, proposals:case_proposals(*), events:case_events(*, actor:actor_id(company,first_name,last_name)), documents:case_document_revisions(*)")
      .eq("id", id)
      .single();
    if (error) throw error;
    return data;
  },

  async upsertIndustrialCase(payload) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour enregistrer un dossier.");
    if (!payload?.reference || !payload?.title) throw new Error("Référence et titre du dossier requis.");

    const { data, error } = await sb
      .from("industrial_cases")
      .upsert({
        reference: payload.reference,
        buyer_id: payload.buyerId || session.user.id,
        supplier_id: payload.supplierId || null,
        title: payload.title,
        process: payload.process || null,
        material: payload.material || null,
        quantity: payload.quantity || null,
        deadline: payload.deadline || null,
        status: payload.status || "published",
        payload: payload.payload || {},
      }, { onConflict: "reference" })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async upsertCaseProposal(caseId, payload) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour enregistrer une proposition.");
    if (!caseId || !payload?.externalRef) throw new Error("Dossier et référence de proposition requis.");

    const { data, error } = await sb
      .from("case_proposals")
      .upsert({
        case_id: caseId,
        supplier_id: payload.supplierId || session.user.id,
        external_ref: payload.externalRef,
        amount_cents: Math.round(Number(payload.amount || 0) * 100),
        lead_time: payload.leadTime || null,
        status: payload.status || "submitted",
        payload: payload.payload || {},
      }, { onConflict: "case_id,external_ref" })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async appendCaseEvent(caseId, { type, label, detail, payload = {} }) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour historiser un événement.");
    if (!caseId || !type || !label) throw new Error("Dossier, type et libellé requis.");

    const { data, error } = await sb.from("case_events").insert({
      case_id: caseId,
      actor_id: session.user.id,
      event_type: type,
      label,
      detail: detail || null,
      payload,
    }).select().single();
    if (error) throw error;
    return data;
  },

  async recordCaseAudit(caseId, { action, entityType, entityId = null, beforeData = null, afterData = null }) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour tracer une action.");
    const { data, error } = await sb.from("case_audit_log").insert({
      case_id: caseId,
      actor_id: session.user.id,
      action,
      entity_type: entityType,
      entity_id: entityId,
      before_data: beforeData,
      after_data: afterData,
    }).select().single();
    if (error) throw error;
    return data;
  },

  async getCaseAuditLog(caseId, { limit = 500 } = {}) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour exporter le journal d'audit.");
    if (!caseId) throw new Error("Dossier requis pour exporter le journal d'audit.");
    const { data, error } = await sb
      .from("case_audit_log")
      .select("id, case_id, actor_id, action, entity_type, entity_id, before_data, after_data, created_at, actor:actor_id(company,first_name,last_name)")
      .eq("case_id", caseId)
      .order("created_at", { ascending: true })
      .limit(limit);
    if (error) throw error;
    return data || [];
  },

  async getCommercialRules() {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour consulter les règles commerciales.");
    const [taxRules, penaltyPolicies] = await Promise.all([
      sb.from("tax_rules")
        .select("country_code, rule_version, standard_rate, supports_zero_rate, supports_reverse_charge, effective_at")
        .order("country_code"),
      sb.from("penalty_policies")
        .select("code, version, status, daily_rate, cap_rate, effective_at, terms")
        .order("code"),
    ]);
    if (taxRules.error) throw taxRules.error;
    if (penaltyPolicies.error) throw penaltyPolicies.error;
    return {
      taxRules: taxRules.data || [],
      penaltyPolicies: penaltyPolicies.data || [],
    };
  },

  async upsertSupplierQualification(caseId, payload) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour qualifier un fournisseur.");
    if (!caseId || !payload?.supplierId) throw new Error("Dossier et fournisseur requis.");
    const { data, error } = await sb.from("supplier_qualifications").upsert({
      case_id: caseId,
      supplier_id: payload.supplierId,
      status: payload.status || "pending",
      criteria: payload.criteria || {},
      evidence: payload.evidence || [],
      reviewed_by: App.state.role === "buyer" && payload.status && payload.status !== "pending" ? session.user.id : null,
      reviewed_at: App.state.role === "buyer" && payload.status && payload.status !== "pending" ? new Date().toISOString() : null,
      valid_until: payload.validUntil || null,
      comments: payload.comments || null,
    }, { onConflict: "case_id,supplier_id" }).select().single();
    if (error) throw error;
    return data;
  },

  async uploadCaseDocument(caseId, file, { revision = "A", documentType = "quality_evidence", metadata = {} } = {}) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour déposer un document.");
    if (!caseId || !file?.name) throw new Error("Dossier et fichier requis.");
    const allowedTypes = new Set([
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "image/jpeg",
      "image/png",
    ]);
    const extension = file.name.toLowerCase().split(".").pop();
    const mimeByExtension = {
      pdf: "application/pdf",
      doc: "application/msword",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      xls: "application/vnd.ms-excel",
      xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
    };
    const contentType = file.type && file.type !== "application/octet-stream"
      ? file.type
      : mimeByExtension[extension];
    if (file.size > 25 * 1024 * 1024) throw new Error("Le document dépasse la taille maximale de 25 Mo.");
    if (!allowedTypes.has(contentType)) throw new Error("Type de document non autorisé.");
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const uniqueId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const path = `${caseId}/${session.user.id}/${uniqueId}-${safeName}`;
    const checksum = globalThis.crypto?.subtle && file.arrayBuffer
      ? await file.arrayBuffer().then(buffer => globalThis.crypto.subtle.digest("SHA-256", buffer))
        .then(hash => Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join(""))
      : null;
    const { error: uploadError } = await sb.storage.from("case-documents").upload(path, file, {
      cacheControl: "3600",
      contentType: contentType || "application/octet-stream",
      upsert: false,
    });
    if (uploadError) {
      SupabaseConfig.logError("storage.case_document_upload", uploadError, { caseId });
      throw uploadError;
    }

    const { data, error } = await sb.from("case_document_revisions").insert({
      case_id: caseId,
      uploaded_by: session.user.id,
      name: file.name,
      revision,
      document_type: documentType,
      storage_path: path,
      checksum,
      metadata: {
        ...metadata,
        size: file.size || null,
        contentType: contentType || "application/octet-stream",
      },
    }).select().single();
    if (error) {
      const { error: cleanupError } = await sb.storage.from("case-documents").remove([path]);
      if (cleanupError) SupabaseConfig.logError("storage.case_document_cleanup", cleanupError, { caseId });
      throw error;
    }
    return data;
  },

  async createCaseDocumentSignedUrl(storagePath, expiresIn = 300) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour accéder à un document.");
    if (!storagePath || typeof storagePath !== "string") throw new Error("Chemin de document requis.");
    const { data, error } = await sb.storage
      .from("case-documents")
      .createSignedUrl(storagePath, expiresIn);
    if (error) {
      SupabaseConfig.logError("storage.case_document_signed_url", error);
      throw error;
    }
    return data.signedUrl;
  },

  async reviewCaseDocument(documentId, { status, expiresAt = null } = {}) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour valider un document.");
    if (!documentId || !["approved", "rejected", "expired"].includes(status)) {
      throw new Error("Statut de validation documentaire invalide.");
    }
    const { data, error } = await sb
      .from("case_document_revisions")
      .update({
        status,
        expires_at: expiresAt,
        approved_by: status === "approved" ? session.user.id : null,
        approved_at: status === "approved" ? new Date().toISOString() : null,
      })
      .eq("id", documentId)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async getExpertProfile() {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour charger le profil expert.");
    const { data, error } = await sb.from("expert_profiles")
      .select("*")
      .eq("user_id", session.user.id)
      .maybeSingle();
    if (error) throw error;
    return data;
  },

  async uploadExpertCv(file) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour déposer un CV.");
    if (!file?.name) throw new Error("Fichier CV requis.");
    const allowedTypes = new Set([
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ]);
    if (file.size > 10 * 1024 * 1024) throw new Error("Le CV dépasse la taille maximale de 10 Mo.");
    if (!allowedTypes.has(file.type)) throw new Error("Format de CV non autorisé.");
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const uniqueId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const path = `${session.user.id}/${uniqueId}-${safeName}`;
    const { error: uploadError } = await sb.storage.from("expert-documents").upload(path, file, {
      cacheControl: "3600",
      contentType: file.type || "application/octet-stream",
      upsert: false,
    });
    if (uploadError) {
      SupabaseConfig.logError("storage.expert_cv_upload", uploadError);
      throw uploadError;
    }

    const { data, error } = await sb.from("expert_profiles").upsert({
      user_id: session.user.id,
      cv_path: path,
      cv_name: file.name,
      cv_size: file.size,
      cv_type: file.type || "application/octet-stream",
      cv_uploaded_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" }).select().single();
    if (error) throw error;
    return data;
  },

  async deleteExpertCv(path) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour supprimer un CV.");
    if (path) {
      const { error: storageError } = await sb.storage.from("expert-documents").remove([path]);
      if (storageError) {
        SupabaseConfig.logError("storage.expert_cv_delete", storageError);
        throw storageError;
      }
    }
    const { error } = await sb.from("expert_profiles").update({
      cv_path: null,
      cv_name: null,
      cv_size: null,
      cv_type: null,
      cv_uploaded_at: null,
      updated_at: new Date().toISOString(),
    }).eq("user_id", session.user.id);
    if (error) throw error;
  },

  async createQualityInspection(caseId, payload) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour déposer un contrôle qualité.");
    const { data, error } = await sb.from("quality_inspections").insert({
      case_id: caseId,
      order_id: payload.orderId || null,
      inspector_id: session.user.id,
      inspection_type: payload.inspectionType || "final",
      status: payload.status || "submitted",
      plan: payload.plan || {},
      measurements: payload.measurements || [],
      evidence: payload.evidence || [],
      result: payload.result || null,
    }).select().single();
    if (error) throw error;
    return data;
  },

  async updateQualityInspection(id, updates) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour valider un contrôle qualité.");
    const patch = { ...updates };
    if (["approved", "rejected", "conditional"].includes(patch.status)) {
      patch.approved_by = session.user.id;
      patch.approved_at = new Date().toISOString();
    }
    const { data, error } = await sb.from("quality_inspections").update(patch).eq("id", id).select().single();
    if (error) throw error;
    return data;
  },

  async upsertNonconformity(caseId, payload) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour déclarer une non-conformité.");
    if (!caseId || !payload?.reference || !payload?.description) {
      throw new Error("Référence et description de non-conformité requises.");
    }
    const { data, error } = await sb.from("nonconformities").upsert({
      case_id: caseId,
      order_id: payload.orderId || null,
      reported_by: session.user.id,
      owner_id: payload.ownerId || null,
      reference: payload.reference,
      severity: payload.severity || "minor",
      status: payload.status || "open",
      description: payload.description,
      containment: payload.containment || null,
      root_cause: payload.rootCause || null,
      corrective_action: payload.correctiveAction || null,
      due_at: payload.dueAt || null,
      closed_at: payload.status === "closed" ? new Date().toISOString() : null,
      evidence: payload.evidence || [],
    }, { onConflict: "case_id,reference" }).select().single();
    if (error) throw error;
    return data;
  },

  async persistWorkflowSnapshot(workflow, { event } = {}) {
    if (!SupabaseConfig.isConfigured() || !workflow) return { persisted: false, reason: "supabase_not_configured" };
    const session = await Auth.getSession();
    if (!session) return { persisted: false, reason: "not_authenticated" };
    const isUuid = value => typeof value === "string"
      && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
    const reference = workflow.reference || workflow.id;
    const workflowStatus = workflow.order?.status || workflow.status;
    const caseStatus = {
      rfq: "published",
      published: "published",
      comparison: "comparison",
      selected: "selected",
      confirmed: "ordered",
      order: "ordered",
      production: "in_production",
      in_production: "in_production",
      quality: "quality_control",
      quality_control: "quality_control",
      shipped: "shipped",
      delivered: "delivered",
      closed: "closed",
      disputed: "disputed",
    }[workflowStatus] || "published";
    let existingCase = null;

    const { data, error } = await sb
      .from("industrial_cases")
      .select("id, buyer_id, supplier_id")
      .eq("reference", reference)
      .maybeSingle();
    if (error) throw error;
    existingCase = data;
    if (App.state.role === "supplier" && !existingCase) {
      return { persisted: false, reason: "case_not_created_by_buyer" };
    }

    const caseRow = await this.upsertIndustrialCase({
      reference,
      buyerId: (isUuid(workflow.buyerId) && workflow.buyerId)
        || existingCase?.buyer_id
        || (App.state.role === "buyer" ? session.user.id : null),
      supplierId: (isUuid(workflow.supplierId) && workflow.supplierId)
        || existingCase?.supplier_id
        || (App.state.role === "supplier" ? session.user.id : null),
      title: workflow.title,
      process: workflow.need?.process,
      material: workflow.need?.material,
      quantity: workflow.need?.quantity,
      deadline: workflow.dueAt,
      status: caseStatus,
      payload: workflow,
    });

    for (const proposal of workflow.proposals || []) {
      const supplierId = proposal.supplierId || (isUuid(proposal.participantId) ? proposal.participantId : null);
      if (App.state.role === "supplier") {
        if (!supplierId || supplierId !== session.user.id) continue;
        await this.upsertCaseProposal(caseRow.id, {
          externalRef: proposal.id,
          supplierId,
          amount: proposal.amount,
          leadTime: proposal.leadTime,
          status: proposal.status,
          payload: proposal,
        });
      } else {
        const { error: proposalError } = await sb
          .from("case_proposals")
          .update({ status: proposal.status || "submitted", payload: proposal })
          .eq("case_id", caseRow.id)
          .eq("external_ref", proposal.id);
        if (proposalError) throw proposalError;
      }
    }

    const selectedProposalId = workflow.decision?.selectedProposalId;
    const selectedProposal = (workflow.proposals || []).find(item => item.id === selectedProposalId);
    const supplierId = selectedProposal
      && (selectedProposal.supplierId || (isUuid(selectedProposal.participantId) ? selectedProposal.participantId : null));
    if (workflow.order?.reference && supplierId && isUuid(caseRow.buyer_id)) {
      const { data: proposalRow } = await sb
        .from("case_proposals")
        .select("id")
        .eq("case_id", caseRow.id)
        .eq("external_ref", selectedProposalId)
        .maybeSingle();
      if (proposalRow) {
        const { data: existingOrder } = await sb
          .from("orders")
          .select("id, status")
          .eq("industrial_case_id", caseRow.id)
          .maybeSingle();
        const desiredStatus = ["pending", "accepted", "in_production", "quality_control", "shipped", "delivered", "disputed", "cancelled"]
          .includes(workflow.order.status) ? workflow.order.status : "accepted";
        if (!existingOrder) {
          await this.createOrderFromProposal({
            caseId: caseRow.id,
            proposalId: proposalRow.id,
            reference: workflow.order.reference,
            quantity: Number(workflow.need?.quantity?.match?.(/\d[\d\s]*/)?.[0]?.replace(/\s/g, "") || 1),
            deliveryAddress: workflow.order.deliveryAddress || null,
          });
        } else if (existingOrder.status !== desiredStatus) {
          await this.updateOrderStatus(existingOrder.id, desiredStatus);
        }
      }
    }

    if (event) {
      await this.appendCaseEvent(caseRow.id, event);
      await this.recordCaseAudit(caseRow.id, {
        action: event.type,
        entityType: "industrial_case",
        entityId: caseRow.id,
        afterData: { label: event.label, detail: event.detail, status: caseStatus },
      });
    }
    return { persisted: true, case: caseRow };
  },

  async persistWorkflowNonconformity(workflow, reason) {
    const result = await this.persistWorkflowSnapshot(workflow, {
      event: {
        type: "nonconformity_opened",
        label: "Non-conformité ouverte",
        detail: reason,
      },
    });
    if (!result.persisted) return result;
    const { data: order, error: orderError } = await sb
      .from("orders")
      .select("id")
      .eq("industrial_case_id", result.case.id)
      .maybeSingle();
    if (orderError) throw orderError;
    const nonconformity = await this.upsertNonconformity(result.case.id, {
      orderId: order?.id || null,
      reference: `NC-${result.case.reference}-${Date.now()}`,
      severity: "major",
      status: "open",
      description: reason,
      containment: "Commande bloquée en litige.",
      correctiveAction: "Analyse de cause et plan d’action corrective à fournir.",
    });
    return { ...result, nonconformity };
  },

  // ════════════════════════════════════════
  // CAPACITÉS DE PRODUCTION
  // ════════════════════════════════════════

  async getCapacities({ process, search, availability, limit = 50 } = {}) {
    let query = sb
      .from("production_capacities")
      .select("*, supplier:supplier_id(company, location, rating)")
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (process && process !== "all") query = query.eq("process", process);
    if (availability) query = query.eq("availability", availability);
    if (search) query = query.or(`title.ilike.%${search}%,process.ilike.%${search}%`);

    const { data, error } = await query;
    if (error) throw error;
    return data;
  },

  async createCapacity(payload) {
    const session = await Auth.getSession();
    const { data, error } = await sb.from("production_capacities").insert({
      ...payload,
      supplier_id: session.user.id,
    }).select().single();
    if (error) throw error;
    return data;
  },

  async updateCapacityAvailability(capacityId, availability) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour modifier une capacité.");
    const availabilityMap = {
      high: "immediate",
      medium: "two_weeks",
      low: "one_month",
      unavailable: "unavailable",
      immediate: "immediate",
      two_weeks: "two_weeks",
      one_month: "one_month",
    };
    const value = availabilityMap[availability];
    if (!value) throw new Error("Disponibilité invalide.");
    const { data, error } = await sb
      .from("production_capacities")
      .update({
        availability: value,
        availability_source: "manual",
        availability_last_confirmed_at: new Date().toISOString(),
      })
      .eq("id", capacityId)
      .eq("supplier_id", session.user.id)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async getProductionNeeds({ process, urgency, search, limit = 50 } = {}) {
    let query = sb
      .from("production_needs")
      .select("*, buyer:buyer_id(company, location)")
      .eq("status", "open")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (urgency) query = query.eq("urgency", urgency);
    if (search) query = query.or(`title.ilike.%${search}%,process.ilike.%${search}%`);

    const { data, error } = await query;
    if (error) throw error;
    return data;
  },

  async getCapacityProposals({ limit = 100 } = {}) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour accéder aux propositions.");
    const { data, error } = await sb
      .from("capacity_proposals")
      .select("*, need:need_id(title, buyer_id), capacity:capacity_id(title, supplier_id)")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw error;
    return data;
  },

  async createProductionNeed(payload) {
    const session = await Auth.getSession();
    const { data, error } = await sb.from("production_needs").insert({
      ...payload,
      buyer_id: session.user.id,
    }).select().single();
    if (error) throw error;
    return data;
  },

  // Matching automatique via la vue PostgreSQL
  async getMatches() {
    const { data, error } = await sb
      .from("capacity_need_matches")
      .select("*")
      .order("match_score", { ascending: false })
      .limit(20);
    if (error) throw error;
    return data;
  },

  async sendCapacityProposal({ needId, capacityId, message, priceCents, leadTime, details = {} }) {
    const session = await Auth.getSession();
    const { data, error } = await sb.from("capacity_proposals").insert({
      need_id: needId,
      capacity_id: capacityId,
      supplier_id: session.user.id,
      message,
      price_cents: priceCents,
      lead_time: leadTime,
      details,
    }).select().single();
    if (error) throw error;

    return data;
  },

  async decideCapacityProposal(proposalId, { status, reason } = {}) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour décider d’une proposition.");
    if (!["accepted", "rejected", "shortlisted"].includes(status)) {
      throw new Error("Statut de décision de proposition invalide.");
    }
    const { data, error } = await sb.from("capacity_proposals").update({
      status,
      decision_reason: reason || null,
      decided_by: session.user.id,
      decided_at: new Date().toISOString(),
    }).eq("id", proposalId).select().single();
    if (error) throw error;
    return data;
  },

  // ════════════════════════════════════════
  // EXPERTS
  // ════════════════════════════════════════

  async getExperts({ domain, search, available, limit = 50 } = {}) {
    let query = sb
      .from("experts")
      .select("*, profile:id(first_name, last_name, company, location, rating, review_count, avatar_url)")
      .order("mission_count", { ascending: false })
      .limit(limit);

    if (domain && domain !== "all") query = query.eq("domain", domain);
    if (available) query = query.neq("availability", "unavailable");
    if (search) query = query.or(`title.ilike.%${search}%,bio.ilike.%${search}%`);

    const { data, error } = await query;
    if (error) throw error;
    return data;
  },

  async getExpert(id) {
    const { data, error } = await sb
      .from("experts")
      .select("*, profile:id(first_name, last_name, company, location, rating, review_count, avatar_url), reviews:id(reviews(*))")
      .eq("id", id)
      .single();
    if (error) throw error;
    return data;
  },

  async upsertExpertCatalog(payload) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour publier un profil expert.");
    const { data, error } = await sb.from("experts").upsert({
      ...payload,
      id: session.user.id,
    }, { onConflict: "id" }).select().single();
    if (error) throw error;
    return data;
  },

  async getMissions({ domain, search, status = "open", limit = 50 } = {}) {
    let query = sb
      .from("missions")
      .select("*, buyer:buyer_id(company, location)")
      .eq("status", status)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (domain && domain !== "all") query = query.eq("domain", domain);
    if (search) query = query.or(`title.ilike.%${search}%,description.ilike.%${search}%`);

    const { data, error } = await query;
    if (error) throw error;
    return data;
  },

  async getMissionProposals({ limit = 100 } = {}) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour accéder aux propositions de mission.");
    const { data, error } = await sb
      .from("mission_proposals")
      .select("*, mission:mission_id(title, buyer_id), expert:expert_id(id, title)")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw error;
    return data;
  },

  async createMission(payload) {
    const session = await Auth.getSession();
    const { data, error } = await sb.from("missions").insert({
      ...payload,
      buyer_id: session.user.id,
    }).select().single();
    if (error) throw error;
    return data;
  },

  async submitMissionProposal({ missionId, message, rateCents, duration, details = {} }) {
    const session = await Auth.getSession();
    const { data, error } = await sb.from("mission_proposals").insert({
      mission_id: missionId,
      expert_id: session.user.id,
      message,
      rate_cents: rateCents,
      duration,
      details,
    }).select().single();
    if (error) throw error;
    return data;
  },

  async decideMissionProposal(proposalId, { status, reason } = {}) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour décider d’une proposition.");
    if (!["accepted", "rejected", "shortlisted"].includes(status)) {
      throw new Error("Statut de décision de proposition invalide.");
    }
    const { data, error } = await sb.from("mission_proposals").update({
      status,
      decision_reason: reason || null,
      decided_by: session.user.id,
      decided_at: new Date().toISOString(),
    }).eq("id", proposalId).select().single();
    if (error) throw error;
    return data;
  },

  async createExpertContractFromProposal(proposalId) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour engager une mission d’expertise.");
    const { data, error } = await sb.rpc("create_expert_contract_from_proposal", {
      p_proposal_id: proposalId,
    });
    if (error) throw error;
    return data;
  },

  async acceptExpertProposalAndCreateContract(proposalId) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour engager une mission d’expertise.");
    const { data, error } = await sb.rpc("accept_expert_proposal_and_create_contract", {
      p_proposal_id: proposalId,
    });
    if (error) throw error;
    return data;
  },

  async signExpertContract(contractId) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour signer le contrat d’expertise.");
    const { data, error } = await sb.rpc("sign_expert_contract", {
      p_contract_id: contractId,
    });
    if (error) throw error;
    return data;
  },

  async submitExpertMilestone(milestoneId, deliverables = {}) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour déposer un livrable.");
    const { data, error } = await sb.rpc("submit_expert_milestone", {
      p_milestone_id: milestoneId,
      p_deliverables: deliverables,
    });
    if (error) throw error;
    return data;
  },

  async reviewExpertMilestone(milestoneId, status) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour valider un livrable.");
    const { data, error } = await sb.rpc("review_expert_milestone", {
      p_milestone_id: milestoneId,
      p_status: status,
    });
    if (error) throw error;
    return data;
  },

  async getExpertInvoices({ limit = 50 } = {}) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour charger les factures d’expertise.");
    const { data, error } = await sb
      .from("expert_invoices")
      .select("*, contract:contract_id(version, status), milestone:milestone_id(title, sequence)")
      .order("issued_at", { ascending: false })
      .limit(limit);
    if (error) throw error;
    return data;
  },

  // ════════════════════════════════════════
  // MESSAGES
  // ════════════════════════════════════════

  async getConversations() {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour charger vos conversations.");
    const { data, error } = await sb
      .from("conversations")
      .select("*, participant1:participant1(id,company,first_name), participant2:participant2(id,company,first_name)")
      .or(`participant1.eq.${session.user.id},participant2.eq.${session.user.id}`)
      .order("last_message_at", { ascending: false });
    if (error) throw error;
    return data;
  },

  async getMessages(conversationId) {
    const { data, error } = await sb
      .from("messages")
      .select("*, sender:sender_id(first_name, company, avatar_url)")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true });
    if (error) throw error;
    return data;
  },

  async sendMessage(conversationId, content) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour envoyer un message.");
    const { data, error } = await sb.from("messages").insert({
      conversation_id: conversationId,
      sender_id: session.user.id,
      content,
    }).select().single();
    if (error) throw error;

    // Mettre à jour le dernier message de la conversation
    const { error: conversationError } = await sb.from("conversations").update({
      last_message: content,
      last_message_at: new Date().toISOString(),
    }).eq("id", conversationId);

    if (conversationError) {
      SupabaseConfig.logError("messages.update_conversation_metadata", conversationError, {
        conversationId,
        messageId: data.id,
      });
    }

    return {
      message: data,
      conversationMetadataUpdated: !conversationError,
    };
  },

  async getOrCreateConversation(otherUserId, contextType, contextId) {
    const session = await Auth.getSession();
    const myId = session.user.id;

    // Chercher une conversation existante
    const { data: existing } = await sb
      .from("conversations")
      .select("id")
      .or(`and(participant1.eq.${myId},participant2.eq.${otherUserId}),and(participant1.eq.${otherUserId},participant2.eq.${myId})`)
      .single();

    if (existing) return existing.id;

    // Créer une nouvelle conversation
    const { data, error } = await sb.from("conversations").insert({
      participant1: myId,
      participant2: otherUserId,
      context_type: contextType,
      context_id: contextId,
    }).select().single();

    if (error) throw error;
    return data.id;
  },

  // ════════════════════════════════════════
  // NOTIFICATIONS
  // ════════════════════════════════════════

  async getNotifications({ limit = 20 } = {}) {
    const session = await Auth.getSession();
    const { data, error } = await sb
      .from("notifications")
      .select("*")
      .eq("user_id", session.user.id)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw error;
    return data;
  },

  async markNotificationRead(id) {
    const { error } = await sb.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id);
    if (error) throw error;
  },

  async markAllNotificationsRead() {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour modifier les notifications.");
    const { error } = await sb.from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", session.user.id)
      .is("read_at", null);
    if (error) throw error;
  },

  // ════════════════════════════════════════
  // REVIEWS
  // ════════════════════════════════════════

  async createReview({ orderId, reviewedId, listingId, rating, comment }) {
    const session = await Auth.getSession();
    const { data, error } = await sb.from("reviews").insert({
      order_id: orderId,
      reviewer_id: session.user.id,
      reviewed_id: reviewedId,
      listing_id: listingId,
      rating,
      comment,
    }).select().single();
    if (error) throw error;
    return data;
  },

  // ════════════════════════════════════════
  // PROFIL
  // ════════════════════════════════════════

  async updateProfile(updates) {
    const session = await Auth.getSession();
    const { data, error } = await sb
      .from("profiles")
      .update(updates)
      .eq("id", session.user.id)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async getMachineConnectors() {
    const { data, error } = await sb
      .from("machine_connectors")
      .select("id, name, connector_type, token_prefix, status, last_seen_at, revoked_at, created_at")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data || [];
  },

  async createMachineConnector({ name, connectorType = "api" }) {
    const { data, error } = await sb.functions.invoke("create-machine-connector", {
      body: { name, connector_type: connectorType },
    });
    if (error) throw error;
    return data;
  },

  async revokeMachineConnector(id) {
    const { error } = await sb
      .from("machine_connectors")
      .update({ status: "revoked", revoked_at: new Date().toISOString() })
      .eq("id", id);
    if (error) throw error;
  },

  async exportMyData() {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour exporter vos données.");
    const [profile, expertProfile, buyerOrders, supplierOrders, invoices, notifications, cases, conversations] = await Promise.all([
      sb.from("profiles").select("*").eq("id", session.user.id).maybeSingle(),
      sb.from("expert_profiles").select("*").eq("user_id", session.user.id).maybeSingle(),
      this.getOrders({ role: "buyer", limit: 500 }),
      this.getOrders({ role: "supplier", limit: 500 }),
      this.getInvoices({ limit: 500 }),
      this.getNotifications({ limit: 500 }),
      this.getIndustrialCases({ limit: 500, includeDocuments: true }),
      this.getConversations(),
    ]);
    for (const result of [profile, expertProfile]) {
      if (result.error) throw result.error;
    }
    const messages = (await Promise.all(
      conversations.map(conversation => this.getMessages(conversation.id))
    )).flat();
    return {
      exportedAt: new Date().toISOString(),
      userId: session.user.id,
      profile: profile.data,
      expertProfile: expertProfile.data,
      orders: [...buyerOrders, ...supplierOrders],
      invoices,
      notifications,
      industrialCases: cases,
      conversations,
      messages,
    };
  },

  async deleteAccount(confirmation) {
    const session = await Auth.getSession();
    if (!session) throw new Error("Une session est requise pour supprimer le compte.");
    if (confirmation !== session.user.email) throw new Error("La confirmation de l’adresse e-mail est incorrecte.");
    const { error } = await sb.functions.invoke("delete-account", {
      body: { confirmation },
    });
    if (error) throw error;
  },

  // ───────────────────────────────────────
  // DEMO fallbacks (évite SupabaseAPI.*)
  // ───────────────────────────────────────

  async listMyOrders() {
    return (DB?.orders || []).map(o => ({
      reference: o.ref,
      status: o.status,
      listing_title: o.product,
      gmv_cents: Math.round((o.gmv || 0) * 100),
      supplier_name: o.supplier,
      created_at: o.date,
    }));
  },

  async listMyListings() {
    return (DB?.listings || []).map(l => ({
      ...l,
      price_cents: Math.round((l.price || 0) * 100),
      price_unit: l.unit,
      description: l.desc,
      status: 'active',
    }));
  },

  async listMyConversations() {
    return [];
  },

  async listMessages() {
    return [];
  },

};
