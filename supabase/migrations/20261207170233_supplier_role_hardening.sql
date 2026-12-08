-- Server-side hardening for supplier, buyer and quality transitions.

CREATE OR REPLACE FUNCTION public.enforce_industrial_case_mutations()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  actor uuid := auth.uid();
BEGIN
  IF actor IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.buyer_id IS DISTINCT FROM OLD.buyer_id THEN
    RAISE EXCEPTION 'buyer_id is immutable';
  END IF;

  IF NEW.supplier_id IS DISTINCT FROM OLD.supplier_id
     AND NOT (OLD.supplier_id IS NULL AND NEW.supplier_id = actor)
     AND actor <> OLD.buyer_id THEN
    RAISE EXCEPTION 'supplier_id can only be assigned by the buyer or the supplier being assigned';
  END IF;

  IF actor = OLD.supplier_id THEN
    IF NEW.status IN ('delivered', 'disputed', 'closed', 'cancelled')
       AND NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'supplier cannot complete, dispute or cancel an industrial case';
    END IF;
    IF NEW.status = 'shipped'
       AND NEW.status IS DISTINCT FROM OLD.status
       AND COALESCE(NEW.payload -> 'quality' ->> 'status', '') <> 'approved' THEN
      RAISE EXCEPTION 'supplier cannot ship before quality approval';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_industrial_case_mutations ON public.industrial_cases;
CREATE TRIGGER trg_enforce_industrial_case_mutations
  BEFORE UPDATE ON public.industrial_cases
  FOR EACH ROW EXECUTE FUNCTION public.enforce_industrial_case_mutations();

CREATE OR REPLACE FUNCTION public.enforce_case_proposal_mutations()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  actor uuid := auth.uid();
  buyer uuid;
BEGIN
  IF actor IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.case_id IS DISTINCT FROM OLD.case_id
     OR NEW.supplier_id IS DISTINCT FROM OLD.supplier_id
     OR NEW.external_ref IS DISTINCT FROM OLD.external_ref THEN
    RAISE EXCEPTION 'case proposal ownership fields are immutable';
  END IF;

  SELECT buyer_id INTO buyer FROM public.industrial_cases WHERE id = OLD.case_id;
  IF actor = OLD.supplier_id THEN
    IF NEW.status IN ('accepted', 'rejected', 'shortlisted')
       AND NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'supplier cannot decide its own proposal';
    END IF;
    IF NEW.amount_cents IS DISTINCT FROM OLD.amount_cents
       AND OLD.status <> 'submitted' THEN
      RAISE EXCEPTION 'proposal amount cannot change after decision';
    END IF;
  ELSIF actor = buyer THEN
    IF NEW.amount_cents IS DISTINCT FROM OLD.amount_cents THEN
      RAISE EXCEPTION 'buyer cannot change supplier proposal amount';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_case_proposal_mutations ON public.case_proposals;
CREATE TRIGGER trg_enforce_case_proposal_mutations
  BEFORE UPDATE ON public.case_proposals
  FOR EACH ROW EXECUTE FUNCTION public.enforce_case_proposal_mutations();

CREATE OR REPLACE FUNCTION public.enforce_supplier_qualification_mutations()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  actor uuid := auth.uid();
  buyer uuid;
BEGIN
  IF actor IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.case_id IS DISTINCT FROM OLD.case_id OR NEW.supplier_id IS DISTINCT FROM OLD.supplier_id THEN
    RAISE EXCEPTION 'qualification ownership fields are immutable';
  END IF;

  SELECT buyer_id INTO buyer FROM public.industrial_cases WHERE id = OLD.case_id;
  IF actor = OLD.supplier_id THEN
    IF NEW.status IN ('approved', 'conditional', 'rejected', 'expired')
       OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
       OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at THEN
      RAISE EXCEPTION 'supplier cannot approve or review its own qualification';
    END IF;
  ELSIF actor = buyer THEN
    IF NEW.status <> OLD.status
       AND NEW.reviewed_by IS DISTINCT FROM actor THEN
      RAISE EXCEPTION 'qualification decisions require the buyer reviewer';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_supplier_qualification_mutations ON public.supplier_qualifications;
CREATE TRIGGER trg_enforce_supplier_qualification_mutations
  BEFORE UPDATE ON public.supplier_qualifications
  FOR EACH ROW EXECUTE FUNCTION public.enforce_supplier_qualification_mutations();

CREATE OR REPLACE FUNCTION public.enforce_quality_inspection_mutations()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  actor uuid := auth.uid();
  supplier uuid;
BEGIN
  IF actor IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.case_id IS DISTINCT FROM OLD.case_id
     OR NEW.inspector_id IS DISTINCT FROM OLD.inspector_id
     OR NEW.order_id IS DISTINCT FROM OLD.order_id THEN
    RAISE EXCEPTION 'quality inspection ownership fields are immutable';
  END IF;

  SELECT supplier_id INTO supplier FROM public.industrial_cases WHERE id = OLD.case_id;
  IF actor = supplier THEN
    IF NEW.status IN ('approved', 'conditional')
       OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
       OR NEW.approved_at IS DISTINCT FROM OLD.approved_at THEN
      RAISE EXCEPTION 'supplier cannot approve its own quality inspection';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_quality_inspection_mutations ON public.quality_inspections;
CREATE TRIGGER trg_enforce_quality_inspection_mutations
  BEFORE UPDATE ON public.quality_inspections
  FOR EACH ROW EXECUTE FUNCTION public.enforce_quality_inspection_mutations();

CREATE OR REPLACE FUNCTION public.enforce_order_mutations()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  actor uuid := auth.uid();
BEGIN
  IF actor IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.buyer_id IS DISTINCT FROM OLD.buyer_id
     OR NEW.supplier_id IS DISTINCT FROM OLD.supplier_id
     OR NEW.industrial_case_id IS DISTINCT FROM OLD.industrial_case_id
     OR NEW.case_proposal_id IS DISTINCT FROM OLD.case_proposal_id
     OR NEW.gmv_cents IS DISTINCT FROM OLD.gmv_cents
     OR NEW.unit_price_cents IS DISTINCT FROM OLD.unit_price_cents
     OR NEW.commission_cents IS DISTINCT FROM OLD.commission_cents
     OR NEW.net_cents IS DISTINCT FROM OLD.net_cents THEN
    RAISE EXCEPTION 'order ownership and financial fields are immutable';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status AND actor = OLD.supplier_id
     AND NOT (
       (OLD.status::text, NEW.status::text) IN (
         ('pending', 'accepted'),
         ('accepted', 'in_production'),
         ('in_production', 'quality_control'),
         ('quality_control', 'shipped')
       )
     ) THEN
    RAISE EXCEPTION 'invalid supplier order transition';
  END IF;
  IF NEW.status = 'shipped'
     AND NEW.status IS DISTINCT FROM OLD.status
     AND OLD.industrial_case_id IS NOT NULL
     AND NOT EXISTS (
       SELECT 1
       FROM public.quality_inspections inspection
       WHERE inspection.case_id = OLD.industrial_case_id
         AND inspection.order_id = OLD.id
         AND inspection.status = 'approved'
         AND inspection.approved_by IS NOT NULL
     ) THEN
    RAISE EXCEPTION 'quality approval is required before shipping an industrial order';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND actor = OLD.buyer_id
     AND NOT (
       (OLD.status::text, NEW.status::text) IN (
         ('pending', 'cancelled'),
         ('accepted', 'cancelled'),
         ('shipped', 'delivered'),
         ('shipped', 'disputed'),
         ('delivered', 'disputed')
       )
     ) THEN
    RAISE EXCEPTION 'invalid buyer order transition';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_order_mutations ON public.orders;
CREATE TRIGGER trg_enforce_order_mutations
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.enforce_order_mutations();