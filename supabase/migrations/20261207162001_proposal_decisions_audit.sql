ALTER TABLE capacity_proposals
  ADD COLUMN IF NOT EXISTS decision_reason TEXT,
  ADD COLUMN IF NOT EXISTS decided_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS decided_at TIMESTAMPTZ;

ALTER TABLE mission_proposals
  ADD COLUMN IF NOT EXISTS decision_reason TEXT,
  ADD COLUMN IF NOT EXISTS decided_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS decided_at TIMESTAMPTZ;

DROP POLICY IF EXISTS "capacity_proposals_update_supplier" ON capacity_proposals;
CREATE POLICY "capacity_proposals_update_parties" ON capacity_proposals
  FOR UPDATE TO authenticated
  USING (
    supplier_id = auth.uid()
    OR need_id IN (SELECT id FROM production_needs WHERE buyer_id = auth.uid())
  )
  WITH CHECK (
    supplier_id = auth.uid()
    OR need_id IN (SELECT id FROM production_needs WHERE buyer_id = auth.uid())
  );

DROP POLICY IF EXISTS "mission_proposals_update_expert" ON mission_proposals;
CREATE POLICY "mission_proposals_update_parties" ON mission_proposals
  FOR UPDATE TO authenticated
  USING (
    expert_id = auth.uid()
    OR mission_id IN (SELECT id FROM missions WHERE buyer_id = auth.uid())
  )
  WITH CHECK (
    expert_id = auth.uid()
    OR mission_id IN (SELECT id FROM missions WHERE buyer_id = auth.uid())
  );