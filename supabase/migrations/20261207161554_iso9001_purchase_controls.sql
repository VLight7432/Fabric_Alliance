-- ISO 9001-oriented purchasing controls:
-- documented requirements, supplier qualification, inspection evidence,
-- nonconformity handling and immutable traceability of business actions.

CREATE TABLE IF NOT EXISTS case_document_revisions (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_id         UUID NOT NULL REFERENCES industrial_cases(id) ON DELETE CASCADE,
  uploaded_by     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  revision        TEXT NOT NULL,
  document_type   TEXT NOT NULL,
  storage_path    TEXT,
  checksum        TEXT,
  status          TEXT NOT NULL DEFAULT 'draft'
                  CHECK (status IN ('draft', 'submitted', 'approved', 'obsolete', 'rejected')),
  approved_by     UUID REFERENCES profiles(id) ON DELETE SET NULL,
  approved_at     TIMESTAMPTZ,
  metadata        JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_case_document_revision_unique
  ON case_document_revisions(case_id, name, revision);
CREATE INDEX IF NOT EXISTS idx_case_document_revisions_case
  ON case_document_revisions(case_id, created_at DESC);

CREATE TABLE IF NOT EXISTS supplier_qualifications (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_id         UUID NOT NULL REFERENCES industrial_cases(id) ON DELETE CASCADE,
  supplier_id     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status          TEXT NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'under_review', 'approved', 'conditional', 'rejected', 'expired')),
  criteria        JSONB NOT NULL DEFAULT '{}'::jsonb,
  evidence        JSONB NOT NULL DEFAULT '[]'::jsonb,
  reviewed_by     UUID REFERENCES profiles(id) ON DELETE SET NULL,
  reviewed_at     TIMESTAMPTZ,
  valid_until     DATE,
  comments        TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (case_id, supplier_id)
);

CREATE INDEX IF NOT EXISTS idx_supplier_qualifications_case
  ON supplier_qualifications(case_id);
CREATE INDEX IF NOT EXISTS idx_supplier_qualifications_supplier
  ON supplier_qualifications(supplier_id);

CREATE TABLE IF NOT EXISTS quality_inspections (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_id         UUID NOT NULL REFERENCES industrial_cases(id) ON DELETE CASCADE,
  order_id        UUID REFERENCES orders(id) ON DELETE SET NULL,
  inspector_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  inspection_type TEXT NOT NULL CHECK (inspection_type IN ('first_article', 'in_process', 'final', 'receipt')),
  status          TEXT NOT NULL DEFAULT 'submitted'
                  CHECK (status IN ('planned', 'submitted', 'approved', 'rejected', 'conditional')),
  plan            JSONB NOT NULL DEFAULT '{}'::jsonb,
  measurements    JSONB NOT NULL DEFAULT '[]'::jsonb,
  evidence        JSONB NOT NULL DEFAULT '[]'::jsonb,
  result          TEXT,
  approved_by     UUID REFERENCES profiles(id) ON DELETE SET NULL,
  approved_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quality_inspections_case
  ON quality_inspections(case_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_quality_inspections_order
  ON quality_inspections(order_id);

CREATE TABLE IF NOT EXISTS nonconformities (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_id         UUID NOT NULL REFERENCES industrial_cases(id) ON DELETE CASCADE,
  order_id        UUID REFERENCES orders(id) ON DELETE SET NULL,
  reported_by     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  owner_id        UUID REFERENCES profiles(id) ON DELETE SET NULL,
  reference       TEXT NOT NULL,
  severity        TEXT NOT NULL DEFAULT 'minor'
                  CHECK (severity IN ('minor', 'major', 'critical')),
  status          TEXT NOT NULL DEFAULT 'open'
                  CHECK (status IN ('open', 'contained', 'root_cause', 'corrective_action', 'verified', 'closed')),
  description     TEXT NOT NULL,
  containment     TEXT,
  root_cause      TEXT,
  corrective_action TEXT,
  due_at          DATE,
  closed_at       TIMESTAMPTZ,
  evidence        JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (case_id, reference)
);

CREATE INDEX IF NOT EXISTS idx_nonconformities_case
  ON nonconformities(case_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_nonconformities_status
  ON nonconformities(status);

CREATE TABLE IF NOT EXISTS case_audit_log (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_id         UUID NOT NULL REFERENCES industrial_cases(id) ON DELETE CASCADE,
  actor_id        UUID REFERENCES profiles(id) ON DELETE SET NULL,
  action          TEXT NOT NULL,
  entity_type     TEXT NOT NULL,
  entity_id       UUID,
  before_data     JSONB,
  after_data      JSONB,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_case_audit_log_case
  ON case_audit_log(case_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_supplier_qualifications_updated_at ON supplier_qualifications;
CREATE TRIGGER trg_supplier_qualifications_updated_at
  BEFORE UPDATE ON supplier_qualifications
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS trg_quality_inspections_updated_at ON quality_inspections;
CREATE TRIGGER trg_quality_inspections_updated_at
  BEFORE UPDATE ON quality_inspections
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS trg_nonconformities_updated_at ON nonconformities;
CREATE TRIGGER trg_nonconformities_updated_at
  BEFORE UPDATE ON nonconformities
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE case_document_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE supplier_qualifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE quality_inspections ENABLE ROW LEVEL SECURITY;
ALTER TABLE nonconformities ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_audit_log ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON case_document_revisions, supplier_qualifications, quality_inspections, nonconformities, case_audit_log FROM anon;
GRANT SELECT, INSERT, UPDATE ON case_document_revisions, supplier_qualifications, quality_inspections, nonconformities TO authenticated;
GRANT SELECT, INSERT ON case_audit_log TO authenticated;

DROP POLICY IF EXISTS "case_document_revisions_select_parties" ON case_document_revisions;
CREATE POLICY "case_document_revisions_select_parties" ON case_document_revisions
  FOR SELECT TO authenticated
  USING (case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid() OR supplier_id = auth.uid()));

DROP POLICY IF EXISTS "case_document_revisions_insert_parties" ON case_document_revisions;
CREATE POLICY "case_document_revisions_insert_parties" ON case_document_revisions
  FOR INSERT TO authenticated
  WITH CHECK (
    uploaded_by = auth.uid()
    AND case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid() OR supplier_id = auth.uid())
  );

DROP POLICY IF EXISTS "case_document_revisions_update_buyer" ON case_document_revisions;
CREATE POLICY "case_document_revisions_update_buyer" ON case_document_revisions
  FOR UPDATE TO authenticated
  USING (case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid()))
  WITH CHECK (case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid()));

DROP POLICY IF EXISTS "supplier_qualifications_select_parties" ON supplier_qualifications;
CREATE POLICY "supplier_qualifications_select_parties" ON supplier_qualifications
  FOR SELECT TO authenticated
  USING (supplier_id = auth.uid() OR case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid() OR supplier_id = auth.uid()));

DROP POLICY IF EXISTS "supplier_qualifications_insert_parties" ON supplier_qualifications;
DROP POLICY IF EXISTS "supplier_qualifications_insert_buyer" ON supplier_qualifications;
CREATE POLICY "supplier_qualifications_insert_parties" ON supplier_qualifications
  FOR INSERT TO authenticated
  WITH CHECK (
    supplier_id = auth.uid()
    OR case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid())
  );

DROP POLICY IF EXISTS "supplier_qualifications_update_parties" ON supplier_qualifications;
CREATE POLICY "supplier_qualifications_update_parties" ON supplier_qualifications
  FOR UPDATE TO authenticated
  USING (supplier_id = auth.uid() OR case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid()))
  WITH CHECK (supplier_id = auth.uid() OR case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid()));

DROP POLICY IF EXISTS "quality_inspections_select_parties" ON quality_inspections;
CREATE POLICY "quality_inspections_select_parties" ON quality_inspections
  FOR SELECT TO authenticated
  USING (inspector_id = auth.uid() OR case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid() OR supplier_id = auth.uid()));

DROP POLICY IF EXISTS "quality_inspections_insert_parties" ON quality_inspections;
CREATE POLICY "quality_inspections_insert_parties" ON quality_inspections
  FOR INSERT TO authenticated
  WITH CHECK (
    inspector_id = auth.uid()
    AND case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid() OR supplier_id = auth.uid())
  );

DROP POLICY IF EXISTS "quality_inspections_update_parties" ON quality_inspections;
CREATE POLICY "quality_inspections_update_parties" ON quality_inspections
  FOR UPDATE TO authenticated
  USING (inspector_id = auth.uid() OR case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid()))
  WITH CHECK (inspector_id = auth.uid() OR case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid()));

DROP POLICY IF EXISTS "nonconformities_select_parties" ON nonconformities;
CREATE POLICY "nonconformities_select_parties" ON nonconformities
  FOR SELECT TO authenticated
  USING (
    reported_by = auth.uid() OR owner_id = auth.uid()
    OR case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid() OR supplier_id = auth.uid())
  );

DROP POLICY IF EXISTS "nonconformities_insert_parties" ON nonconformities;
CREATE POLICY "nonconformities_insert_parties" ON nonconformities
  FOR INSERT TO authenticated
  WITH CHECK (
    reported_by = auth.uid()
    AND case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid() OR supplier_id = auth.uid())
  );

DROP POLICY IF EXISTS "nonconformities_update_parties" ON nonconformities;
CREATE POLICY "nonconformities_update_parties" ON nonconformities
  FOR UPDATE TO authenticated
  USING (reported_by = auth.uid() OR owner_id = auth.uid() OR case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid()))
  WITH CHECK (reported_by = auth.uid() OR owner_id = auth.uid() OR case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid()));

DROP POLICY IF EXISTS "case_audit_log_select_parties" ON case_audit_log;
CREATE POLICY "case_audit_log_select_parties" ON case_audit_log
  FOR SELECT TO authenticated
  USING (case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid() OR supplier_id = auth.uid()));

DROP POLICY IF EXISTS "case_audit_log_insert_parties" ON case_audit_log;
CREATE POLICY "case_audit_log_insert_parties" ON case_audit_log
  FOR INSERT TO authenticated
  WITH CHECK (
    actor_id = auth.uid()
    AND case_id IN (SELECT id FROM industrial_cases WHERE buyer_id = auth.uid() OR supplier_id = auth.uid())
  );