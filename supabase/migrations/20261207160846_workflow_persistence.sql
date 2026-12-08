-- Persist the industrial RFQ workflow independently from marketplace orders.
-- All identifiers are UUIDs so rows can be safely related to auth.users.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum
    WHERE enumtypid = 'order_status'::regtype
      AND enumlabel = 'quality_control'
  ) THEN
    ALTER TYPE order_status ADD VALUE 'quality_control';
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS industrial_cases (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  reference     TEXT NOT NULL UNIQUE,
  buyer_id      UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  supplier_id   UUID REFERENCES profiles(id) ON DELETE SET NULL,
  title         TEXT NOT NULL,
  process       TEXT,
  material      TEXT,
  quantity      TEXT,
  deadline      DATE,
  status        TEXT NOT NULL DEFAULT 'published'
                CHECK (status IN ('published', 'comparison', 'selected', 'ordered',
                                  'in_production', 'quality_control', 'shipped',
                                  'delivered', 'disputed', 'closed', 'cancelled')),
  payload       JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_industrial_cases_buyer ON industrial_cases(buyer_id);
CREATE INDEX IF NOT EXISTS idx_industrial_cases_supplier ON industrial_cases(supplier_id);
CREATE INDEX IF NOT EXISTS idx_industrial_cases_status ON industrial_cases(status);

CREATE TABLE IF NOT EXISTS case_proposals (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_id               UUID NOT NULL REFERENCES industrial_cases(id) ON DELETE CASCADE,
  supplier_id           UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  external_ref          TEXT NOT NULL,
  amount_cents          BIGINT NOT NULL CHECK (amount_cents >= 0),
  lead_time             TEXT,
  status                TEXT NOT NULL DEFAULT 'submitted'
                        CHECK (status IN ('submitted', 'shortlisted', 'accepted', 'rejected', 'withdrawn')),
  payload               JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (case_id, external_ref)
);

CREATE INDEX IF NOT EXISTS idx_case_proposals_case ON case_proposals(case_id);
CREATE INDEX IF NOT EXISTS idx_case_proposals_supplier ON case_proposals(supplier_id);

CREATE TABLE IF NOT EXISTS case_events (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_id     UUID NOT NULL REFERENCES industrial_cases(id) ON DELETE CASCADE,
  actor_id    UUID REFERENCES profiles(id) ON DELETE SET NULL,
  event_type  TEXT NOT NULL,
  label       TEXT NOT NULL,
  detail      TEXT,
  payload     JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_case_events_case ON case_events(case_id, created_at DESC);

CREATE TABLE IF NOT EXISTS case_documents (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_id     UUID NOT NULL REFERENCES industrial_cases(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  storage_path TEXT,
  document_type TEXT,
  version     TEXT,
  status      TEXT NOT NULL DEFAULT 'pending',
  metadata    JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_case_documents_case ON case_documents(case_id, created_at DESC);

ALTER TABLE orders
  ALTER COLUMN listing_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS industrial_case_id UUID REFERENCES industrial_cases(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS case_proposal_id UUID REFERENCES case_proposals(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_orders_industrial_case ON orders(industrial_case_id);

DROP TRIGGER IF EXISTS trg_industrial_cases_updated_at ON industrial_cases;
CREATE TRIGGER trg_industrial_cases_updated_at
  BEFORE UPDATE ON industrial_cases
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS trg_case_proposals_updated_at ON case_proposals;
CREATE TRIGGER trg_case_proposals_updated_at
  BEFORE UPDATE ON case_proposals
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE industrial_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_documents ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON industrial_cases, case_proposals, case_events, case_documents FROM anon;
GRANT SELECT, INSERT, UPDATE ON industrial_cases, case_proposals, case_events, case_documents TO authenticated;

DROP POLICY IF EXISTS "industrial_cases_select_parties" ON industrial_cases;
CREATE POLICY "industrial_cases_select_parties" ON industrial_cases
  FOR SELECT TO authenticated
  USING (buyer_id = auth.uid() OR supplier_id = auth.uid());

DROP POLICY IF EXISTS "industrial_cases_insert_buyer" ON industrial_cases;
CREATE POLICY "industrial_cases_insert_buyer" ON industrial_cases
  FOR INSERT TO authenticated
  WITH CHECK (buyer_id = auth.uid());

DROP POLICY IF EXISTS "industrial_cases_update_parties" ON industrial_cases;
CREATE POLICY "industrial_cases_update_parties" ON industrial_cases
  FOR UPDATE TO authenticated
  USING (buyer_id = auth.uid() OR supplier_id = auth.uid())
  WITH CHECK (buyer_id = auth.uid() OR supplier_id = auth.uid());

DROP POLICY IF EXISTS "case_proposals_select_parties" ON case_proposals;
CREATE POLICY "case_proposals_select_parties" ON case_proposals
  FOR SELECT TO authenticated
  USING (
    supplier_id = auth.uid()
    OR case_id IN (
      SELECT id FROM industrial_cases
      WHERE buyer_id = auth.uid() OR supplier_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "case_proposals_insert_supplier" ON case_proposals;
CREATE POLICY "case_proposals_insert_supplier" ON case_proposals
  FOR INSERT TO authenticated
  WITH CHECK (
    supplier_id = auth.uid()
    AND case_id IN (SELECT id FROM industrial_cases WHERE supplier_id IS NULL OR supplier_id = auth.uid())
  );

DROP POLICY IF EXISTS "case_proposals_update_parties" ON case_proposals;
CREATE POLICY "case_proposals_update_parties" ON case_proposals
  FOR UPDATE TO authenticated
  USING (
    supplier_id = auth.uid()
    OR case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid())
  )
  WITH CHECK (
    supplier_id = auth.uid()
    OR case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid())
  );

DROP POLICY IF EXISTS "case_events_select_parties" ON case_events;
CREATE POLICY "case_events_select_parties" ON case_events
  FOR SELECT TO authenticated
  USING (case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid() OR supplier_id = auth.uid()));

DROP POLICY IF EXISTS "case_events_insert_parties" ON case_events;
CREATE POLICY "case_events_insert_parties" ON case_events
  FOR INSERT TO authenticated
  WITH CHECK (
    actor_id = auth.uid()
    AND case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid() OR supplier_id = auth.uid())
  );

DROP POLICY IF EXISTS "case_documents_select_parties" ON case_documents;
CREATE POLICY "case_documents_select_parties" ON case_documents
  FOR SELECT TO authenticated
  USING (case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid() OR supplier_id = auth.uid()));

DROP POLICY IF EXISTS "case_documents_insert_parties" ON case_documents;
CREATE POLICY "case_documents_insert_parties" ON case_documents
  FOR INSERT TO authenticated
  WITH CHECK (
    uploaded_by = auth.uid()
    AND case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid() OR supplier_id = auth.uid())
  );