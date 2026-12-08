DROP POLICY IF EXISTS "experts_insert_own" ON public.experts;
CREATE POLICY "experts_insert_own" ON public.experts
  FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());