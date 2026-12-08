-- ═══════════════════════════════════════════════════════
-- Fabric'alliance — Supabase Schema
-- Migration 001 — Schéma complet
-- ═══════════════════════════════════════════════════════

-- Extensions requises (Postgres/Supabase)
-- pgcrypto: gen_random_uuid()
-- pg_trgm: similarity()
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";


-- Compatibilité : mappe uuid_generate_v4() sur gen_random_uuid()
CREATE OR REPLACE FUNCTION uuid_generate_v4()
RETURNS uuid
LANGUAGE sql
AS $$
  SELECT gen_random_uuid();
$$;

-- ───────────────────────────────────────
-- ENUM TYPES
-- ───────────────────────────────────────

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
    CREATE TYPE user_role AS ENUM ('buyer', 'supplier', 'expert', 'admin');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'order_status') THEN
    CREATE TYPE order_status AS ENUM ('pending', 'accepted', 'in_production', 'shipped', 'delivered', 'disputed', 'cancelled');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'listing_status') THEN
    CREATE TYPE listing_status AS ENUM ('draft', 'pending_review', 'active', 'paused', 'rejected');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'capacity_availability') THEN
    CREATE TYPE capacity_availability AS ENUM ('immediate', 'two_weeks', 'one_month', 'unavailable');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'mission_status') THEN
    CREATE TYPE mission_status AS ENUM ('open', 'in_progress', 'completed', 'cancelled');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_status') THEN
    CREATE TYPE payment_status AS ENUM ('pending', 'held', 'released', 'refunded', 'disputed');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'urgency_level') THEN
    CREATE TYPE urgency_level AS ENUM ('urgent', 'standard', 'flexible');
  END IF;
END;
$$;

-- ───────────────────────────────────────
-- PROFILES (étend auth.users de Supabase)
-- ───────────────────────────────────────

CREATE TABLE profiles (
  id            UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role          user_role   NOT NULL DEFAULT 'buyer',
  first_name    TEXT,
  last_name     TEXT,
  company       TEXT,
  siret         TEXT,
  location      TEXT,
  sector        TEXT,
  phone         TEXT,
  avatar_url    TEXT,
  bio           TEXT,
  website       TEXT,

  -- Stripe
  stripe_customer_id TEXT UNIQUE,
  stripe_account_id  TEXT UNIQUE, -- pour les fournisseurs/experts (Connect)
  stripe_onboarded   BOOLEAN DEFAULT FALSE,

  -- Stats
  rating         NUMERIC(3,2) DEFAULT 0,
  review_count   INTEGER      DEFAULT 0,
  total_gmv      BIGINT       DEFAULT 0, -- en centimes

  -- Abonnement
  plan           TEXT         DEFAULT 'free', -- free | pro | enterprise
  plan_expires_at TIMESTAMPTZ,

  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Trigger: met à jour updated_at automatiquement
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ───────────────────────────────────────
-- MARKETPLACE LISTINGS
-- ───────────────────────────────────────

CREATE TABLE listings (
  id            UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
  supplier_id   UUID          NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title         TEXT          NOT NULL,
  description   TEXT,
  category      TEXT          NOT NULL,
  emoji         TEXT          DEFAULT '⚙️',
  price_cents   BIGINT        NOT NULL, -- prix en centimes
  price_unit    TEXT          NOT NULL DEFAULT 'unité',
  stock         INTEGER,
  lead_time     TEXT,
  moq           INTEGER       DEFAULT 1, -- minimum order quantity
  status        listing_status NOT NULL DEFAULT 'pending_review',
  certified     BOOLEAN       DEFAULT FALSE,
  is_pro        BOOLEAN       DEFAULT FALSE,
  specs         JSONB         DEFAULT '[]', -- [{label, value}]
  images        TEXT[]        DEFAULT '{}',
  tags          TEXT[]        DEFAULT '{}',
  view_count    INTEGER       DEFAULT 0,
  order_count   INTEGER       DEFAULT 0,
  rating        NUMERIC(3,2)  DEFAULT 0,
  review_count  INTEGER       DEFAULT 0,
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_listings_supplier   ON listings(supplier_id);
CREATE INDEX idx_listings_category   ON listings(category);
CREATE INDEX idx_listings_status     ON listings(status);
CREATE INDEX idx_listings_search     ON listings USING GIN (to_tsvector('french', title || ' ' || COALESCE(description,'')));

CREATE TRIGGER trg_listings_updated_at
  BEFORE UPDATE ON listings FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ───────────────────────────────────────
-- ORDERS (marketplace)
-- ───────────────────────────────────────

CREATE TABLE orders (
  id               UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
  reference        TEXT          UNIQUE NOT NULL, -- #CMD-XXXX
  buyer_id         UUID          NOT NULL REFERENCES profiles(id),
  supplier_id      UUID          NOT NULL REFERENCES profiles(id),
  listing_id       UUID          NOT NULL REFERENCES listings(id),
  quantity         INTEGER       NOT NULL DEFAULT 1,

  -- Montants en centimes
  unit_price_cents BIGINT        NOT NULL,
  gmv_cents        BIGINT        NOT NULL, -- montant total brut
  commission_cents BIGINT        NOT NULL, -- 17% du GMV
  net_cents        BIGINT        NOT NULL, -- GMV - commission

  -- Stripe
  stripe_payment_intent_id TEXT,
  stripe_transfer_id       TEXT, -- virement vers le fournisseur
  payment_status           payment_status NOT NULL DEFAULT 'pending',

  status           order_status  NOT NULL DEFAULT 'pending',
  notes            TEXT,
  delivery_address JSONB,
  tracking_number  TEXT,
  delivered_at     TIMESTAMPTZ,
  dispute_reason   TEXT,

  created_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_orders_buyer    ON orders(buyer_id);
CREATE INDEX idx_orders_supplier ON orders(supplier_id);
CREATE INDEX idx_orders_status   ON orders(status);

CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Séquence pour les références commandes
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_class WHERE relkind = 'S' AND relname = 'order_ref_seq'
  ) THEN
    CREATE SEQUENCE order_ref_seq START 1000;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION generate_order_ref()
RETURNS TRIGGER AS $$
BEGIN
  NEW.reference = '#CMD-' || nextval('order_ref_seq');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_order_ref
  BEFORE INSERT ON orders
  FOR EACH ROW EXECUTE FUNCTION generate_order_ref();

-- ───────────────────────────────────────
-- REVIEWS
-- ───────────────────────────────────────

CREATE TABLE reviews (
  id           UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id     UUID        REFERENCES orders(id) ON DELETE SET NULL,
  reviewer_id  UUID        NOT NULL REFERENCES profiles(id),
  reviewed_id  UUID        NOT NULL REFERENCES profiles(id),
  listing_id   UUID        REFERENCES listings(id) ON DELETE SET NULL,
  rating       INTEGER     NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment      TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_reviews_unique ON reviews(order_id, reviewer_id);

-- Trigger: recalcule la note moyenne après chaque review
CREATE OR REPLACE FUNCTION refresh_rating()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE profiles
  SET rating = (SELECT AVG(rating) FROM reviews WHERE reviewed_id = NEW.reviewed_id),
      review_count = (SELECT COUNT(*) FROM reviews WHERE reviewed_id = NEW.reviewed_id)
  WHERE id = NEW.reviewed_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_refresh_rating
  AFTER INSERT OR UPDATE ON reviews
  FOR EACH ROW EXECUTE FUNCTION refresh_rating();

-- ───────────────────────────────────────
-- CAPACITÉS DE PRODUCTION
-- ───────────────────────────────────────

CREATE TABLE production_capacities (
  id             UUID                  PRIMARY KEY DEFAULT uuid_generate_v4(),
  supplier_id    UUID                  NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title          TEXT                  NOT NULL,
  process        TEXT                  NOT NULL, -- tournage, découpe laser…
  machine        TEXT,
  emoji          TEXT                  DEFAULT '🏭',
  description    TEXT,
  materials      TEXT[]                DEFAULT '{}',
  max_dimensions TEXT,
  monthly_volume TEXT,
  price_range    TEXT,
  certification  TEXT,
  availability   capacity_availability NOT NULL DEFAULT 'immediate',
  specs          JSONB                 DEFAULT '[]',
  status         listing_status        NOT NULL DEFAULT 'active',
  view_count     INTEGER               DEFAULT 0,
  created_at     TIMESTAMPTZ           NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ           NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_capacities_supplier    ON production_capacities(supplier_id);
CREATE INDEX idx_capacities_process     ON production_capacities(process);
CREATE INDEX idx_capacities_availability ON production_capacities(availability);
CREATE INDEX idx_capacities_search      ON production_capacities USING GIN (to_tsvector('french', title || ' ' || process));

CREATE TRIGGER trg_capacities_updated_at
  BEFORE UPDATE ON production_capacities FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ───────────────────────────────────────
-- BESOINS DE PRODUCTION
-- ───────────────────────────────────────

CREATE TABLE production_needs (
  id          UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
  buyer_id    UUID          NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title       TEXT          NOT NULL,
  process     TEXT          NOT NULL,
  material    TEXT,
  quantity    TEXT,
  description TEXT,
  budget_min  BIGINT,       -- en centimes
  budget_max  BIGINT,
  deadline    DATE,
  urgency     urgency_level NOT NULL DEFAULT 'standard',
  tags        TEXT[]        DEFAULT '{}',
  emoji       TEXT          DEFAULT '📋',
  status      mission_status NOT NULL DEFAULT 'open',
  proposal_count INTEGER    DEFAULT 0,
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_needs_buyer   ON production_needs(buyer_id);
CREATE INDEX idx_needs_process ON production_needs(process);
CREATE INDEX idx_needs_status  ON production_needs(status);

CREATE TRIGGER trg_needs_updated_at
  BEFORE UPDATE ON production_needs FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ───────────────────────────────────────
-- CAPACITY PROPOSALS (mise en relation)
-- ───────────────────────────────────────

CREATE TABLE capacity_proposals (
  id           UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
  need_id      UUID          NOT NULL REFERENCES production_needs(id) ON DELETE CASCADE,
  capacity_id  UUID          REFERENCES production_capacities(id) ON DELETE SET NULL,
  supplier_id  UUID          NOT NULL REFERENCES profiles(id),
  message      TEXT,
  price_cents  BIGINT,
  lead_time    TEXT,
  status       TEXT          NOT NULL DEFAULT 'pending', -- pending|accepted|rejected
  created_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

ALTER TABLE capacity_proposals ENABLE ROW LEVEL SECURITY;

-- Idempotence: les policies peuvent déjà exister si la migration est rejouée
DROP POLICY IF EXISTS "capacity_proposals_select_own" ON capacity_proposals;
DROP POLICY IF EXISTS "capacity_proposals_insert_supplier" ON capacity_proposals;
DROP POLICY IF EXISTS "capacity_proposals_update_supplier" ON capacity_proposals;

CREATE POLICY "capacity_proposals_select_own" ON capacity_proposals
  FOR SELECT USING (
    supplier_id = auth.uid() OR
    need_id IN (SELECT id FROM production_needs WHERE buyer_id = auth.uid())
  );

CREATE POLICY "capacity_proposals_insert_supplier" ON capacity_proposals
  FOR INSERT WITH CHECK (supplier_id = auth.uid());

CREATE POLICY "capacity_proposals_update_supplier" ON capacity_proposals
  FOR UPDATE USING (supplier_id = auth.uid());

-- ───────────────────────────────────────
-- EXPERTS
-- ───────────────────────────────────────

CREATE TABLE experts (
  id              UUID        PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  title           TEXT        NOT NULL,
  domain          TEXT        NOT NULL,
  skills          TEXT[]      DEFAULT '{}',
  certifications  TEXT[]      DEFAULT '{}',
  experience_years INTEGER,
  daily_rate_cents BIGINT,    -- TJM en centimes
  availability    TEXT        DEFAULT 'available', -- available|busy|unavailable
  available_from  DATE,
  bio             TEXT,
  domains         TEXT[]      DEFAULT '{}',
  mission_count   INTEGER     DEFAULT 0,
  verified        BOOLEAN     DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_experts_domain ON experts(domain);
CREATE INDEX idx_experts_search ON experts USING GIN (to_tsvector('french', title || ' ' || COALESCE(bio,'')));
CREATE INDEX idx_experts_skills ON experts USING GIN (skills);

CREATE TRIGGER trg_experts_updated_at
  BEFORE UPDATE ON experts FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ───────────────────────────────────────
-- MISSIONS D'EXPERTISE
-- ───────────────────────────────────────

CREATE TABLE missions (
  id             UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
  buyer_id       UUID          NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  expert_id      UUID          REFERENCES experts(id) ON DELETE SET NULL,
  title          TEXT          NOT NULL,
  domain         TEXT          NOT NULL,
  description    TEXT,
  skills_needed  TEXT[]        DEFAULT '{}',
  budget_min     BIGINT,       -- en centimes
  budget_max     BIGINT,
  deadline       DATE,
  urgency        urgency_level NOT NULL DEFAULT 'standard',
  status         mission_status NOT NULL DEFAULT 'open',
  proposal_count INTEGER       DEFAULT 0,

  -- Stripe (paiement mission)
  stripe_payment_intent_id TEXT,
  payment_status           payment_status DEFAULT 'pending',

  started_at     TIMESTAMPTZ,
  completed_at   TIMESTAMPTZ,
  created_at     TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_missions_buyer  ON missions(buyer_id);
CREATE INDEX idx_missions_expert ON missions(expert_id);
CREATE INDEX idx_missions_status ON missions(status);
CREATE INDEX idx_missions_domain ON missions(domain);

CREATE TRIGGER trg_missions_updated_at
  BEFORE UPDATE ON missions FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ───────────────────────────────────────
-- MISSION PROPOSALS
-- ───────────────────────────────────────

CREATE TABLE mission_proposals (
  id          UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  mission_id  UUID        NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  expert_id   UUID        NOT NULL REFERENCES experts(id),
  message     TEXT,
  rate_cents  BIGINT,     -- TJM proposé
  duration    TEXT,
  status      TEXT        NOT NULL DEFAULT 'pending',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE mission_proposals ENABLE ROW LEVEL SECURITY;

-- Idempotence: rejouer la migration ne doit pas échouer
DROP POLICY IF EXISTS "mission_proposals_select_parties" ON mission_proposals;
DROP POLICY IF EXISTS "mission_proposals_insert_expert" ON mission_proposals;
DROP POLICY IF EXISTS "mission_proposals_update_expert" ON mission_proposals;

CREATE POLICY "mission_proposals_select_parties" ON mission_proposals
  FOR SELECT USING (
    expert_id = auth.uid() OR
    mission_id IN (SELECT id FROM missions WHERE buyer_id = auth.uid())
  );

CREATE POLICY "mission_proposals_insert_expert" ON mission_proposals
  FOR INSERT WITH CHECK (expert_id = auth.uid());

CREATE POLICY "mission_proposals_update_expert" ON mission_proposals
  FOR UPDATE USING (expert_id = auth.uid());

-- ───────────────────────────────────────
-- MESSAGES (conversations)
-- ───────────────────────────────────────

CREATE TABLE conversations (
  id           UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  participant1 UUID        NOT NULL REFERENCES profiles(id),
  participant2 UUID        NOT NULL REFERENCES profiles(id),
  context_type TEXT,       -- 'order' | 'capacity' | 'mission'
  context_id   UUID,
  last_message TEXT,
  last_message_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_conv_unique ON conversations(
  LEAST(participant1::TEXT, participant2::TEXT),
  GREATEST(participant1::TEXT, participant2::TEXT)
);

CREATE TABLE messages (
  id              UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id UUID        NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id       UUID        NOT NULL REFERENCES profiles(id),
  content         TEXT        NOT NULL,
  read_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_messages_conv   ON messages(conversation_id);
CREATE INDEX idx_messages_sender ON messages(sender_id);

-- ───────────────────────────────────────
-- NOTIFICATIONS
-- ───────────────────────────────────────

CREATE TABLE notifications (
  id         UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id    UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type       TEXT        NOT NULL, -- 'order_update' | 'new_proposal' | 'message' | 'payment'
  title      TEXT        NOT NULL,
  body       TEXT,
  data       JSONB       DEFAULT '{}',
  read_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notif_user ON notifications(user_id, read_at);

-- ───────────────────────────────────────
-- STRIPE EVENTS LOG (webhook idempotence)
-- ───────────────────────────────────────

CREATE TABLE stripe_events (
  id         TEXT        PRIMARY KEY, -- Stripe event ID
  type       TEXT        NOT NULL,
  processed  BOOLEAN     DEFAULT FALSE,
  data       JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ═══════════════════════════════════════════════════════
-- ROW LEVEL SECURITY (RLS)
-- ═══════════════════════════════════════════════════════

ALTER TABLE profiles              ENABLE ROW LEVEL SECURITY;
ALTER TABLE listings              ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders                ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews               ENABLE ROW LEVEL SECURITY;
ALTER TABLE production_capacities ENABLE ROW LEVEL SECURITY;
ALTER TABLE production_needs      ENABLE ROW LEVEL SECURITY;
ALTER TABLE experts               ENABLE ROW LEVEL SECURITY;
ALTER TABLE missions              ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages              ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations         ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications         ENABLE ROW LEVEL SECURITY;
ALTER TABLE capacity_proposals    ENABLE ROW LEVEL SECURITY;
ALTER TABLE mission_proposals     ENABLE ROW LEVEL SECURITY;

-- PROFILES: lecture publique, écriture uniquement sur son propre profil
CREATE POLICY "profiles_select_public" ON profiles FOR SELECT USING (TRUE);
CREATE POLICY "profiles_update_own"    ON profiles FOR UPDATE USING (auth.uid() = id);

-- LISTINGS: lecture publique des annonces actives, modification par le fournisseur
CREATE POLICY "listings_select_active" ON listings FOR SELECT USING (status = 'active' OR supplier_id = auth.uid());
CREATE POLICY "listings_insert_own"    ON listings FOR INSERT WITH CHECK (supplier_id = auth.uid());
CREATE POLICY "listings_update_own"    ON listings FOR UPDATE USING (supplier_id = auth.uid());
CREATE POLICY "listings_delete_own"    ON listings FOR DELETE USING (supplier_id = auth.uid());

-- ORDERS: visible par acheteur et fournisseur concernés
CREATE POLICY "orders_select_own" ON orders FOR SELECT USING (buyer_id = auth.uid() OR supplier_id = auth.uid());
CREATE POLICY "orders_insert_buyer" ON orders FOR INSERT WITH CHECK (buyer_id = auth.uid());
CREATE POLICY "orders_update_parties" ON orders FOR UPDATE USING (buyer_id = auth.uid() OR supplier_id = auth.uid());

-- CAPACITÉS: lecture publique, écriture par fournisseur
CREATE POLICY "capacities_select_public" ON production_capacities FOR SELECT USING (status = 'active' OR supplier_id = auth.uid());
CREATE POLICY "capacities_insert_own"    ON production_capacities FOR INSERT WITH CHECK (supplier_id = auth.uid());
CREATE POLICY "capacities_update_own"    ON production_capacities FOR UPDATE USING (supplier_id = auth.uid());

-- BESOINS: lecture publique des besoins ouverts
CREATE POLICY "needs_select_public" ON production_needs FOR SELECT USING (status = 'open' OR buyer_id = auth.uid());
CREATE POLICY "needs_insert_own"    ON production_needs FOR INSERT WITH CHECK (buyer_id = auth.uid());
CREATE POLICY "needs_update_own"    ON production_needs FOR UPDATE USING (buyer_id = auth.uid());

-- EXPERTS: lecture publique
CREATE POLICY "experts_select_public" ON experts FOR SELECT USING (TRUE);
CREATE POLICY "experts_update_own"    ON experts FOR UPDATE USING (id = auth.uid());

-- MISSIONS: lecture publique des missions ouvertes
CREATE POLICY "missions_select_public" ON missions FOR SELECT USING (status = 'open' OR buyer_id = auth.uid() OR expert_id = auth.uid());
CREATE POLICY "missions_insert_own"    ON missions FOR INSERT WITH CHECK (buyer_id = auth.uid());
CREATE POLICY "missions_update_parties" ON missions FOR UPDATE USING (buyer_id = auth.uid() OR expert_id = auth.uid());

-- MESSAGES: visible uniquement par les participants
CREATE POLICY "messages_select_own" ON messages FOR SELECT USING (
  sender_id = auth.uid() OR
  conversation_id IN (SELECT id FROM conversations WHERE participant1 = auth.uid() OR participant2 = auth.uid())
);
CREATE POLICY "messages_insert_own" ON messages FOR INSERT WITH CHECK (sender_id = auth.uid());

-- NOTIFICATIONS: visible par le destinataire uniquement
CREATE POLICY "notif_select_own" ON notifications FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "notif_update_own" ON notifications FOR UPDATE USING (user_id = auth.uid());







-- ═══════════════════════════════════════════════════════
-- TRIGGER: Créer le profil automatiquement à l'inscription
-- ═══════════════════════════════════════════════════════

-- Désactivation du trigger de création automatique de profil :
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS handle_new_user();

-- ═══════════════════════════════════════════════════════
-- VIEWS UTILES
-- ═══════════════════════════════════════════════════════

DROP VIEW IF EXISTS listings_with_supplier;
CREATE VIEW listings_with_supplier
WITH (security_invoker = true) AS
SELECT
  l.*,
  p.first_name, p.last_name, p.company, p.location AS supplier_location,
  p.rating AS supplier_rating, p.review_count AS supplier_reviews,
  p.stripe_onboarded
FROM listings l
JOIN profiles p ON l.supplier_id = p.id
WHERE l.status = 'active';


DROP VIEW IF EXISTS capacity_need_matches;
CREATE VIEW capacity_need_matches
WITH (security_invoker = true) AS
SELECT
  pn.id AS need_id, pn.title AS need_title, pn.process, pn.buyer_id,
  pc.id AS capacity_id, pc.title AS capacity_title, pc.supplier_id,
  pc.availability,
  -- Score de matching simple (peut être amélioré avec pg_trgm ou embeddings)
  similarity(pn.process, pc.process) AS match_score
FROM production_needs pn
CROSS JOIN production_capacities pc
WHERE
  pn.status = 'open'
  AND pc.status = 'active'
  AND pc.availability != 'unavailable'
  AND similarity(pn.process, pc.process) > 0.1
ORDER BY match_score DESC;
