ALTER TABLE public.industrial_cases
  ADD COLUMN IF NOT EXISTS sla_rule_version TEXT NOT NULL DEFAULT '1.0',
  ADD COLUMN IF NOT EXISTS response_due_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS dispute_due_at TIMESTAMPTZ;

ALTER TABLE public.case_proposals
  ADD COLUMN IF NOT EXISTS sla_rule_version TEXT NOT NULL DEFAULT '1.0',
  ADD COLUMN IF NOT EXISTS response_due_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS valid_until TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.apply_case_sla_defaults()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  base_time TIMESTAMPTZ := COALESCE(NEW.created_at, now());
BEGIN
  IF NEW.response_due_at IS NULL THEN
    NEW.response_due_at := base_time + interval '48 hours';
  END IF;
  IF NEW.dispute_due_at IS NULL THEN
    NEW.dispute_due_at := base_time + interval '30 days';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_apply_case_sla_defaults ON public.industrial_cases;
CREATE TRIGGER trg_apply_case_sla_defaults
  BEFORE INSERT ON public.industrial_cases
  FOR EACH ROW
  EXECUTE FUNCTION public.apply_case_sla_defaults();

CREATE OR REPLACE FUNCTION public.apply_proposal_sla_defaults()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  base_time TIMESTAMPTZ := COALESCE(NEW.created_at, now());
BEGIN
  IF NEW.response_due_at IS NULL THEN
    NEW.response_due_at := base_time + interval '48 hours';
  END IF;
  IF NEW.valid_until IS NULL THEN
    NEW.valid_until := base_time + interval '30 days';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_apply_proposal_sla_defaults ON public.case_proposals;
CREATE TRIGGER trg_apply_proposal_sla_defaults
  BEFORE INSERT ON public.case_proposals
  FOR EACH ROW
  EXECUTE FUNCTION public.apply_proposal_sla_defaults();

CREATE OR REPLACE FUNCTION public.enforce_supplier_qualification_evidence()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status IN ('approved', 'conditional') THEN
    IF NEW.reviewed_by IS NULL OR NEW.reviewed_at IS NULL THEN
      RAISE EXCEPTION 'qualification decision requires a reviewer and review date';
    END IF;
    IF jsonb_typeof(NEW.evidence) <> 'array' OR jsonb_array_length(NEW.evidence) = 0 THEN
      RAISE EXCEPTION 'qualification decision requires evidence';
    END IF;
    IF NEW.valid_until IS NULL OR NEW.valid_until <= CURRENT_DATE THEN
      RAISE EXCEPTION 'qualification decision requires a future validity date';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_supplier_qualification_evidence
  ON public.supplier_qualifications;
CREATE TRIGGER trg_enforce_supplier_qualification_evidence
  BEFORE INSERT OR UPDATE ON public.supplier_qualifications
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_supplier_qualification_evidence();

CREATE INDEX IF NOT EXISTS idx_industrial_cases_response_due
  ON public.industrial_cases(response_due_at)
  WHERE status IN ('published', 'comparison');

CREATE INDEX IF NOT EXISTS idx_case_proposals_valid_until
  ON public.case_proposals(valid_until)
  WHERE status IN ('submitted', 'shortlisted');