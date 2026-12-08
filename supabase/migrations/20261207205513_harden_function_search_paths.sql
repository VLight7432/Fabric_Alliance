ALTER FUNCTION public.uuid_generate_v4()
  SET search_path = pg_catalog, public;

ALTER FUNCTION public.update_updated_at()
  SET search_path = pg_catalog, public;

ALTER FUNCTION public.generate_order_ref()
  SET search_path = pg_catalog, public;

ALTER FUNCTION public.refresh_rating()
  SET search_path = pg_catalog, public;

ALTER FUNCTION public.enforce_industrial_case_mutations()
  SET search_path = pg_catalog, public;

ALTER FUNCTION public.enforce_case_proposal_mutations()
  SET search_path = pg_catalog, public;

ALTER FUNCTION public.enforce_supplier_qualification_mutations()
  SET search_path = pg_catalog, public;

ALTER FUNCTION public.enforce_quality_inspection_mutations()
  SET search_path = pg_catalog, public;

ALTER FUNCTION public.enforce_order_mutations()
  SET search_path = pg_catalog, public;

ALTER FUNCTION public.enforce_mission_proposal_mutations()
  SET search_path = pg_catalog, public;

ALTER FUNCTION public.enforce_invoice_mutations()
  SET search_path = pg_catalog, public;