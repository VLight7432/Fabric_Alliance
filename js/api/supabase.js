// js/api/supabase.js — Client Supabase + Auth

// ─── Chargement du SDK (CDN pour le MVP, npm install @supabase/supabase-js en prod)
// <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js"></script>

const { createClient } = supabase; // global depuis le CDN

// ── Initialisation du client ──────────────────────────────────
const SUPABASE_URL = window.ENV?.SUPABASE_URL || "https://YOUR_PROJECT.supabase.co";
const SUPABASE_ANON_KEY = window.ENV?.SUPABASE_ANON_KEY || "YOUR_ANON_KEY";

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
  realtime: { params: { eventsPerSecond: 10 } },
});

// ═══════════════════════════════════════════════
// AUTH MODULE
// ═══════════════════════════════════════════════

const Auth = {
  // Inscription
  async signUp(email, password, role, { firstName, lastName, company } = {}) {
    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: {
        data: { role, first_name: firstName, last_name: lastName, company },
      },
    });
    if (error) throw error;

    // Mettre à jour le profil avec les infos supplémentaires
    if (data.user) {
      await sb.from("profiles").update({
        role,
        first_name: firstName,
        last_name: lastName,
        company,
      }).eq("id", data.user.id);
    }

    return data;
  },

  // Connexion
  async signIn(email, password) {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  },

  // OAuth (LinkedIn pour les pros)
  async signInWithLinkedIn() {
    const { error } = await sb.auth.signInWithOAuth({
      provider: "linkedin_oidc",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) throw error;
  },

  // Déconnexion
  async signOut() {
    const { error } = await sb.auth.signOut();
    if (error) throw error;
  },

  // Session courante
  async getSession() {
    const { data: { session } } = await sb.auth.getSession();
    return session;
  },

  // Profil utilisateur complet
  async getProfile(userId) {
    const { data, error } = await sb.from("profiles").select("*").eq("id", userId).single();
    if (error) throw error;
    return data;
  },

  // Observer les changements d'auth
  onAuthStateChange(callback) {
    return sb.auth.onAuthStateChange(callback);
  },
};

// ═══════════════════════════════════════════════
// REALTIME — Notifications live
// ═══════════════════════════════════════════════

const Realtime = {
  channels: {},

  // Abonnement aux notifications de l'utilisateur courant
  subscribeToNotifications(userId, callback) {
    const channel = sb
      .channel(`notifications:${userId}`)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "notifications",
        filter: `user_id=eq.${userId}`,
      }, (payload) => callback(payload.new))
      .subscribe();

    this.channels.notifications = channel;
    return channel;
  },

  // Abonnement aux mises à jour d'une commande
  subscribeToOrder(orderId, callback) {
    const channel = sb
      .channel(`order:${orderId}`)
      .on("postgres_changes", {
        event: "UPDATE",
        schema: "public",
        table: "orders",
        filter: `id=eq.${orderId}`,
      }, (payload) => callback(payload.new))
      .subscribe();

    this.channels[`order_${orderId}`] = channel;
    return channel;
  },

  // Messages en temps réel
  subscribeToMessages(conversationId, callback) {
    const channel = sb
      .channel(`messages:${conversationId}`)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "messages",
        filter: `conversation_id=eq.${conversationId}`,
      }, (payload) => callback(payload.new))
      .subscribe();

    this.channels[`conv_${conversationId}`] = channel;
    return channel;
  },

  unsubscribe(key) {
    if (this.channels[key]) {
      sb.removeChannel(this.channels[key]);
      delete this.channels[key];
    }
  },

  unsubscribeAll() {
    Object.values(this.channels).forEach(ch => sb.removeChannel(ch));
    this.channels = {};
  },
};
