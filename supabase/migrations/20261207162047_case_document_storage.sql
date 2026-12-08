INSERT INTO storage.buckets (id, name, public)
VALUES ('case-documents', 'case-documents', false)
ON CONFLICT (id) DO UPDATE SET public = false;

DROP POLICY IF EXISTS "case_documents_storage_read_parties" ON storage.objects;
CREATE POLICY "case_documents_storage_read_parties" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'case-documents'
    AND (
      CASE
        WHEN name ~ '^[0-9a-fA-F-]{36}/' THEN split_part(name, '/', 1)::uuid
        ELSE NULL
      END
    ) IN (
      SELECT id FROM industrial_cases
      WHERE buyer_id = auth.uid() OR supplier_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "case_documents_storage_insert_parties" ON storage.objects;
CREATE POLICY "case_documents_storage_insert_parties" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'case-documents'
    AND owner_id = auth.uid()::text
    AND (
      CASE
        WHEN name ~ '^[0-9a-fA-F-]{36}/' THEN split_part(name, '/', 1)::uuid
        ELSE NULL
      END
    ) IN (
      SELECT id FROM industrial_cases
      WHERE buyer_id = auth.uid() OR supplier_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "case_documents_storage_delete_owner" ON storage.objects;
CREATE POLICY "case_documents_storage_delete_owner" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'case-documents' AND owner_id = auth.uid()::text);

DO $$
DECLARE
  table_name TEXT;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'industrial_cases',
    'case_events',
    'case_proposals',
    'quality_inspections',
    'nonconformities'
  ] LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = table_name
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', table_name);
    END IF;
  END LOOP;
END;
$$;