ALTER TABLE public.case_document_revisions
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

ALTER TABLE public.case_document_revisions
  DROP CONSTRAINT IF EXISTS case_document_revisions_status_check;

ALTER TABLE public.case_document_revisions
  ADD CONSTRAINT case_document_revisions_status_check
  CHECK (status IN ('draft', 'pending', 'approved', 'rejected', 'expired'));