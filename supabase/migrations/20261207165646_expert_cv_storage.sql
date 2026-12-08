-- Private CV storage and per-user expert profile metadata.

CREATE TABLE IF NOT EXISTS public.expert_profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  cv_path text,
  cv_name text,
  cv_size bigint,
  cv_type text,
  cv_uploaded_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.expert_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "expert_profiles_owner_select" ON public.expert_profiles;
CREATE POLICY "expert_profiles_owner_select" ON public.expert_profiles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "expert_profiles_owner_insert" ON public.expert_profiles;
CREATE POLICY "expert_profiles_owner_insert" ON public.expert_profiles
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "expert_profiles_owner_update" ON public.expert_profiles;
CREATE POLICY "expert_profiles_owner_update" ON public.expert_profiles
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "expert_profiles_owner_delete" ON public.expert_profiles;
CREATE POLICY "expert_profiles_owner_delete" ON public.expert_profiles
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

REVOKE ALL ON public.expert_profiles FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.expert_profiles TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'expert-documents',
  'expert-documents',
  false,
  10485760,
  ARRAY[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "expert_documents_owner_select" ON storage.objects;
CREATE POLICY "expert_documents_owner_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'expert-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "expert_documents_owner_insert" ON storage.objects;
CREATE POLICY "expert_documents_owner_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'expert-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "expert_documents_owner_update" ON storage.objects;
CREATE POLICY "expert_documents_owner_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'expert-documents' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'expert-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "expert_documents_owner_delete" ON storage.objects;
CREATE POLICY "expert_documents_owner_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'expert-documents' AND (storage.foldername(name))[1] = auth.uid()::text);