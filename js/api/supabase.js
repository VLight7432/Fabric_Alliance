// js/api/supabase.js — Client Supabase + Auth

// ─── Chargement du SDK (CDN pour le MVP, npm install @supabase/supabase-js en prod)
// <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js"></script>

const supabaseSdk = window.supabase;
const createClient = supabaseSdk?.createClient;

// ── Initialisation du client ──────────────────────────────────
const SUPABASE_URL = window.ENV?.SUPABASE_URL || "https://YOUR_PROJECT.supabase.co";
const SUPABASE_ANON_KEY = window.ENV?.SUPABASE_ANON_KEY || "YOUR_ANON_KEY";
const SUPABASE_CONFIGURED = typeof createClient === "function"
  && !SUPABASE_URL.includes("YOUR_PROJECT")
  && !SUPABASE_ANON_KEY.includes("YOUR_ANON_KEY");

const missingSdkError = () => new Error(
  "Le SDK Supabase est indisponible. Le mode démo reste disponible, mais la connexion distante est désactivée.",
);

const sb = SUPABASE_CONFIGURED
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
    realtime: { params: { eventsPerSecond: 10 } },
  })
  : {
    auth: {
      async getSession() {
        return { data: { session: null }, error: null };
      },
      async signUp() {
        return { data: null, error: missingSdkError() };
      },
      async signInWithPassword() {
        return { data: null, error: missingSdkError() };
      },
      async signInWithOAuth() {
        return { data: null, error: missingSdkError() };
      },
      async signOut() {
        return { error: null };
      },
      onAuthStateChange() {
        return { data: { subscription: { unsubscribe() {} } } };
      },
    },
    from() {
      throw missingSdkError();
    },
    functions: {
      async invoke() {
        return { data: null, error: missingSdkError() };
      },
    },
    channel() {
      throw missingSdkError();
    },
    removeChannel() {},
  };

const SupabaseConfig = {
  isConfigured() {
    return SUPABASE_CONFIGURED;
  },

  logError(operation, error, context = {}) {
    if (typeof Utils !== "undefined" && typeof Utils.log === "function") {
      Utils.log("error", `supabase.${operation}`, {
        message: error?.message || String(error),
        code: error?.code || null,
        ...context,
      });
    } else {
      console.error(`[Supabase] ${operation}`, error);
    }
  },
};

// ═══════════════════════════════════════════════
// AUTH MODULE
// ═══════════════════════════════════════════════

const Auth = {
  // Inscription
  async signUp(email, password, { firstName, lastName, company, role = "buyer" } = {}) {
    const initialRole = ["buyer", "supplier", "expert"].includes(role) ? role : "buyer";
    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: {
        data: { first_name: firstName, last_name: lastName, company, role: initialRole },
      },
    });
    if (error) {
      SupabaseConfig.logError("auth.sign_up", error);
      throw error;
    }

    return data;
  },

  // Connexion
  async signIn(email, password) {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) {
      SupabaseConfig.logError("auth.sign_in", error);
      throw error;
    }
    return data;
  },

  // OAuth (LinkedIn pour les pros)
  async signInWithLinkedIn() {
    const { error } = await sb.auth.signInWithOAuth({
      provider: "linkedin_oidc",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      SupabaseConfig.logError("auth.oauth", error);
      throw error;
    }
  },

  // Déconnexion
  async signOut() {
    const { error } = await sb.auth.signOut();
    if (error) {
      SupabaseConfig.logError("auth.sign_out", error);
      throw error;
    }
    if (typeof Realtime !== "undefined") Realtime.unsubscribeAll();
    if (typeof NotificationsView !== "undefined") NotificationsView.realtimeUserId = null;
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
    return sb.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        Realtime.unsubscribeAll();
        if (typeof NotificationsView !== "undefined") NotificationsView.realtimeUserId = null;
      }
      callback(event, session);
    });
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

  subscribeToIndustrialCase(caseId, callback) {
    const channel = sb
      .channel(`industrial-case:${caseId}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "industrial_cases",
        filter: `id=eq.${caseId}`,
      }, callback)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "case_events",
        filter: `case_id=eq.${caseId}`,
      }, callback)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "case_proposals",
        filter: `case_id=eq.${caseId}`,
      }, callback)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "quality_inspections",
        filter: `case_id=eq.${caseId}`,
      }, callback)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "nonconformities",
        filter: `case_id=eq.${caseId}`,
      }, callback)
      .subscribe();

    this.channels[`case_${caseId}`] = channel;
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

  subscribeToInvoices(userId, callback) {
    const channel = sb
      .channel(`invoices:${userId}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "invoices",
        filter: `buyer_id=eq.${userId}`,
      }, (payload) => callback(payload))
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "invoices",
        filter: `supplier_id=eq.${userId}`,
      }, (payload) => callback(payload))
      .subscribe();

    this.channels[`invoices_${userId}`] = channel;
    return channel;
  },

  subscribeToCapacityAvailability(callback) {
    const channel = sb
      .channel("capacity-availability")
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "production_capacities",
      }, callback)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "capacity_slots",
      }, callback)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "capacity_reservations",
      }, callback)
      .subscribe((status, error) => {
        if (error || status === "CHANNEL_ERROR") {
          SupabaseConfig.logError("realtime.capacity_availability", error || new Error(status));
        }
      });

    this.channels.capacityAvailability = channel;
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
