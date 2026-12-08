REVOKE ALL ON public.invoices FROM anon;
REVOKE DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.invoices FROM authenticated;
GRANT SELECT, INSERT, UPDATE ON public.invoices TO authenticated;

REVOKE ALL ON public.case_document_revisions FROM anon;
REVOKE DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.case_document_revisions FROM authenticated;
GRANT SELECT, INSERT, UPDATE ON public.case_document_revisions TO authenticated;

REVOKE ALL ON public.expert_profiles FROM anon;