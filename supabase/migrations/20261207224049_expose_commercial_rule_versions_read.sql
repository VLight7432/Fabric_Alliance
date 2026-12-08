DROP POLICY IF EXISTS commercial_rule_versions_select_authenticated
  ON public.commercial_rule_versions;

CREATE POLICY commercial_rule_versions_select_authenticated
  ON public.commercial_rule_versions
  FOR SELECT
  TO authenticated
  USING (true);