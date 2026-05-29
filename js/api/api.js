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
    const { data, error } = await sb.from("listings").insert({
      ...payload,
      supplier_id: session.user.id,
      price_cents: Math.round(payload.price * 100),
    }).select().single();
    if (error) throw error;
    return data;
  },

  async updateListing(id, updates) {
    const { data, error } = await sb.from("listings").update(updates).eq("id", id).select().single();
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

  async createOrder({ listingId, quantity, deliveryAddress }) {
    const session = await Auth.getSession();

    // 1. Récupérer le listing pour les prix
    const listing = await this.getListing(listingId);

    const gmvCents = listing.price_cents * quantity;
    const commissionCents = Math.round(gmvCents * 0.17);
    const netCents = gmvCents - commissionCents;

    // 2. Créer le Payment Intent Stripe AVANT d'enregistrer la commande
    const paymentIntent = await StripeAPI.createPaymentIntent({
      amount: gmvCents,
      supplierId: listing.supplier_id,
      supplierStripeAccountId: listing.stripe_account_id,
      metadata: { listing_id: listingId, buyer_id: session.user.id, supplier_id: listing.supplier_id },
    });

    // 3. Créer la commande en BDD
    const { data: order, error } = await sb.from("orders").insert({
      buyer_id: session.user.id,
      supplier_id: listing.supplier_id,
      listing_id: listingId,
      quantity,
      unit_price_cents: listing.price_cents,
      gmv_cents: gmvCents,
      commission_cents: commissionCents,
      net_cents: netCents,
      stripe_payment_intent_id: paymentIntent.id,
      delivery_address: deliveryAddress,
    }).select().single();

    if (error) throw error;

    return { order, clientSecret: paymentIntent.client_secret };
  },

  async updateOrderStatus(orderId, status, extra = {}) {
    const { data, error } = await sb.from("orders").update({ status, ...extra }).eq("id", orderId).select().single();
    if (error) throw error;
    return data;
  },

  async confirmDelivery(orderId) {
    // Option A (paiement capturé immédiatement via destination charge):
    // pas de "release" Stripe à la livraison. On marque simplement la commande livrée.
    const { data, error } = await sb
      .from("orders")
      .update({
        status: "delivered",
        delivered_at: new Date().toISOString(),
      })
      .eq("id", orderId)
      .select()
      .single();

    if (error) throw error;
    return data;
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

  async sendCapacityProposal({ needId, capacityId, message, priceCents, leadTime }) {
    const session = await Auth.getSession();
    const { data, error } = await sb.from("capacity_proposals").insert({
      need_id: needId,
      capacity_id: capacityId,
      supplier_id: session.user.id,
      message,
      price_cents: priceCents,
      lead_time: leadTime,
    }).select().single();
    if (error) throw error;

    // Incrémenter le compteur de propositions
    await sb.from("production_needs")
      .update({ proposal_count: sb.rpc("increment", { x: 1 }) })
      .eq("id", needId);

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

  async createMission(payload) {
    const session = await Auth.getSession();
    const { data, error } = await sb.from("missions").insert({
      ...payload,
      buyer_id: session.user.id,
    }).select().single();
    if (error) throw error;
    return data;
  },

  async submitMissionProposal({ missionId, message, rateCents, duration }) {
    const session = await Auth.getSession();
    const { data, error } = await sb.from("mission_proposals").insert({
      mission_id: missionId,
      expert_id: session.user.id,
      message,
      rate_cents: rateCents,
      duration,
    }).select().single();
    if (error) throw error;
    return data;
  },

  // ════════════════════════════════════════
  // MESSAGES
  // ════════════════════════════════════════

  async getConversations() {
    const session = await Auth.getSession();
    const { data, error } = await sb
      .from("conversations")
      .select("*, other:participant1(company,first_name), participant2(company,first_name)")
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
    const { data, error } = await sb.from("messages").insert({
      conversation_id: conversationId,
      sender_id: session.user.id,
      content,
    }).select().single();
    if (error) throw error;

    // Mettre à jour le dernier message de la conversation
    await sb.from("conversations").update({
      last_message: content,
      last_message_at: new Date().toISOString(),
    }).eq("id", conversationId);

    return data;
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

  async getNotifications() {
    const session = await Auth.getSession();
    const { data, error } = await sb
      .from("notifications")
      .select("*")
      .eq("user_id", session.user.id)
      .order("created_at", { ascending: false })
      .limit(20);
    if (error) throw error;
    return data;
  },

  async markNotificationRead(id) {
    await sb.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id);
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
