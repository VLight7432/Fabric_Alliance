ALTER TABLE public.case_audit_log ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.case_audit_log FROM anon;
REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.case_audit_log FROM authenticated;
GRANT SELECT, INSERT ON public.case_audit_log TO authenticated;

DROP POLICY IF EXISTS case_audit_log_select_parties ON public.case_audit_log;
CREATE POLICY case_audit_log_select_parties
  ON public.case_audit_log FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.industrial_cases c
      WHERE c.id = case_audit_log.case_id
        AND auth.uid() IN (c.buyer_id, c.supplier_id)
    )
  );

DROP POLICY IF EXISTS case_audit_log_insert_parties ON public.case_audit_log;
CREATE POLICY case_audit_log_insert_parties
  ON public.case_audit_log FOR INSERT TO authenticated
  WITH CHECK (
    actor_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.industrial_cases c
      WHERE c.id = case_audit_log.case_id
        AND auth.uid() IN (c.buyer_id, c.supplier_id)
    )
  );