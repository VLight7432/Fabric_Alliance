CREATE OR REPLACE FUNCTION public.apply_case_sla_defaults()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  base_time TIMESTAMPTZ := COALESCE(NEW.created_at, now());
  rule_row public.commercial_rule_versions%ROWTYPE;
BEGIN
  SELECT *
    INTO rule_row
  FROM public.commercial_rule_versions
  WHERE version = NEW.sla_rule_version
    AND effective_at <= base_time
  ORDER BY effective_at DESC
  LIMIT 1;

  IF rule_row.version IS NULL THEN
    RAISE EXCEPTION 'commercial rule version not found: %', NEW.sla_rule_version;
  END IF;

  IF NEW.response_due_at IS NULL THEN
    NEW.response_due_at := base_time + make_interval(hours => rule_row.expertise_response_hours);
  END IF;
  IF NEW.dispute_due_at IS NULL THEN
    NEW.dispute_due_at := base_time + make_interval(days => rule_row.dispute_window_days);
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.apply_proposal_sla_defaults()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  base_time TIMESTAMPTZ := COALESCE(NEW.created_at, now());
  rule_row public.commercial_rule_versions%ROWTYPE;
BEGIN
  SELECT *
    INTO rule_row
  FROM public.commercial_rule_versions
  WHERE version = NEW.sla_rule_version
    AND effective_at <= base_time
  ORDER BY effective_at DESC
  LIMIT 1;

  IF rule_row.version IS NULL THEN
    RAISE EXCEPTION 'commercial rule version not found: %', NEW.sla_rule_version;
  END IF;

  IF NEW.response_due_at IS NULL THEN
    NEW.response_due_at := base_time + make_interval(hours => rule_row.expertise_response_hours);
  END IF;
  IF NEW.valid_until IS NULL THEN
    NEW.valid_until := base_time + make_interval(days => rule_row.proposal_validity_days);
  END IF;
  RETURN NEW;
END;
$$;