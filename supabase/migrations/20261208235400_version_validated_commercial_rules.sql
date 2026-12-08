CREATE TABLE IF NOT EXISTS public.commercial_offer_rules (
  offer_type TEXT PRIMARY KEY
    CHECK (offer_type IN ('order', 'expertise', 'capacity', 'recurring')),
  rule_version TEXT NOT NULL,
  commission_rate NUMERIC(6,5) NOT NULL CHECK (commission_rate >= 0 AND commission_rate <= 1),
  effective_at TIMESTAMPTZ NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true
);

ALTER TABLE public.commercial_offer_rules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.commercial_offer_rules FROM anon;
GRANT SELECT ON public.commercial_offer_rules TO authenticated, service_role;
CREATE POLICY commercial_offer_rules_select
  ON public.commercial_offer_rules FOR SELECT TO authenticated
  USING (active = true);

INSERT INTO public.commercial_offer_rules (
  offer_type, rule_version, commission_rate, effective_at
)
VALUES
  ('order', '2026.1', 0.17, now()),
  ('expertise', '2026.1', 0.17, now()),
  ('capacity', '2026.1', 0.17, now()),
  ('recurring', '2026.1', 0.17, now())
ON CONFLICT (offer_type) DO NOTHING;

CREATE OR REPLACE FUNCTION private.calculate_offer_commercials(
  p_amount_cents BIGINT,
  p_offer_type TEXT
)
RETURNS TABLE (
  commission_cents BIGINT,
  net_cents BIGINT,
  rule_version TEXT
)
LANGUAGE plpgsql
STABLE
SET search_path = public, private, pg_temp
AS $$
DECLARE
  rule_row public.commercial_offer_rules%ROWTYPE;
BEGIN
  IF p_amount_cents < 0 THEN
    RAISE EXCEPTION 'amount must be non-negative';
  END IF;
  SELECT * INTO rule_row
  FROM public.commercial_offer_rules
  WHERE offer_type = p_offer_type AND active = true AND effective_at <= now();
  IF rule_row.offer_type IS NULL THEN
    RAISE EXCEPTION 'commercial offer rule not found: %', p_offer_type;
  END IF;
  commission_cents := round(p_amount_cents * rule_row.commission_rate)::BIGINT;
  net_cents := p_amount_cents - commission_cents;
  rule_version := rule_row.rule_version;
  RETURN NEXT;
END;
$$;

CREATE TABLE IF NOT EXISTS public.sla_criticality_rules (
  criticality TEXT PRIMARY KEY CHECK (criticality IN ('critical', 'high', 'normal')),
  response_hours INTEGER NOT NULL CHECK (response_hours > 0),
  rule_version TEXT NOT NULL,
  effective_at TIMESTAMPTZ NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true
);

ALTER TABLE public.sla_criticality_rules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sla_criticality_rules FROM anon;
GRANT SELECT ON public.sla_criticality_rules TO authenticated, service_role;
CREATE POLICY sla_criticality_rules_select
  ON public.sla_criticality_rules FOR SELECT TO authenticated
  USING (active = true);

INSERT INTO public.sla_criticality_rules (
  criticality, response_hours, rule_version, effective_at
)
VALUES
  ('critical', 4, '2026.1', now()),
  ('high', 24, '2026.1', now()),
  ('normal', 48, '2026.1', now())
ON CONFLICT (criticality) DO NOTHING;

CREATE OR REPLACE FUNCTION public.resolve_expertise_sla_hours(
  p_criticality TEXT DEFAULT 'normal'
)
RETURNS INTEGER
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT response_hours
  FROM public.sla_criticality_rules
  WHERE criticality = COALESCE(p_criticality, 'normal')
    AND active = true
    AND effective_at <= now()
$$;

ALTER TABLE public.missions
  ADD COLUMN IF NOT EXISTS criticality TEXT NOT NULL DEFAULT 'normal'
    CHECK (criticality IN ('critical', 'high', 'normal')),
  ADD COLUMN IF NOT EXISTS sla_hours INTEGER,
  ADD COLUMN IF NOT EXISTS sla_rule_version TEXT;

CREATE OR REPLACE FUNCTION public.apply_mission_sla_defaults()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  sla_row public.sla_criticality_rules%ROWTYPE;
BEGIN
  SELECT * INTO sla_row
  FROM public.sla_criticality_rules
  WHERE criticality = COALESCE(NEW.criticality, 'normal')
    AND active = true
    AND effective_at <= now();
  IF sla_row.criticality IS NULL THEN
    RAISE EXCEPTION 'active SLA rule missing for criticality: %', NEW.criticality;
  END IF;
  IF NEW.sla_hours IS NULL OR NEW.criticality IS DISTINCT FROM OLD.criticality THEN
    NEW.sla_hours := sla_row.response_hours;
    NEW.sla_rule_version := sla_row.rule_version;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_apply_mission_sla_defaults ON public.missions;
CREATE TRIGGER trg_apply_mission_sla_defaults
  BEFORE INSERT OR UPDATE ON public.missions
  FOR EACH ROW EXECUTE FUNCTION public.apply_mission_sla_defaults();

CREATE TABLE IF NOT EXISTS public.retention_policies (
  retention_class TEXT PRIMARY KEY CHECK (retention_class IN ('evidence', 'contract', 'invoice', 'audit')),
  retention_years INTEGER NOT NULL CHECK (retention_years > 0),
  rule_version TEXT NOT NULL,
  effective_at TIMESTAMPTZ NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true
);

ALTER TABLE public.retention_policies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.retention_policies FROM anon;
GRANT SELECT ON public.retention_policies TO authenticated, service_role;
CREATE POLICY retention_policies_select
  ON public.retention_policies FOR SELECT TO authenticated
  USING (active = true);

INSERT INTO public.retention_policies (
  retention_class, retention_years, rule_version, effective_at
)
VALUES
  ('evidence', 5, '2026.1', now()),
  ('contract', 10, '2026.1', now()),
  ('invoice', 10, '2026.1', now()),
  ('audit', 10, '2026.1', now())
ON CONFLICT (retention_class) DO NOTHING;

ALTER TABLE public.case_document_revisions
  ADD COLUMN IF NOT EXISTS retention_class TEXT NOT NULL DEFAULT 'evidence'
    CHECK (retention_class IN ('evidence', 'contract', 'invoice', 'audit'));

CREATE OR REPLACE FUNCTION public.apply_document_retention()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.expires_at IS NULL THEN
    NEW.expires_at := public.resolve_retention_deadline(NEW.retention_class, NEW.created_at);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_apply_document_retention ON public.case_document_revisions;
CREATE TRIGGER trg_apply_document_retention
  BEFORE INSERT OR UPDATE ON public.case_document_revisions
  FOR EACH ROW EXECUTE FUNCTION public.apply_document_retention();

CREATE OR REPLACE FUNCTION public.resolve_retention_deadline(
  p_retention_class TEXT,
  p_created_at TIMESTAMPTZ DEFAULT now()
)
RETURNS TIMESTAMPTZ
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT p_created_at + make_interval(years => retention_years)
  FROM public.retention_policies
  WHERE retention_class = p_retention_class AND active = true
    AND effective_at <= now()
$$;

CREATE OR REPLACE FUNCTION public.enforce_order_adjustment_validated_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  order_gmv BIGINT;
  retention_total BIGINT;
BEGIN
  SELECT gmv_cents INTO order_gmv FROM public.orders WHERE id = NEW.order_id;
  IF order_gmv IS NULL THEN
    RAISE EXCEPTION 'order not found for adjustment';
  END IF;
  IF NEW.kind = 'retention' AND NEW.amount_cents > round(order_gmv * 0.10) THEN
    RAISE EXCEPTION 'retention exceeds 10 percent of GMV';
  END IF;
  IF NEW.kind IN ('refund', 'credit') AND NEW.amount_cents > order_gmv THEN
    RAISE EXCEPTION 'refund or credit exceeds amount paid';
  END IF;
  IF NEW.kind = 'retention' THEN
    SELECT COALESCE(sum(amount_cents), 0) INTO retention_total
    FROM public.order_adjustments
    WHERE order_id = NEW.order_id AND kind = 'retention'
      AND status IN ('approved', 'applied') AND id IS DISTINCT FROM NEW.id;
    IF NEW.status IN ('approved', 'applied')
       AND retention_total + NEW.amount_cents > round(order_gmv * 0.10) THEN
      RAISE EXCEPTION 'total retention exceeds 10 percent of GMV';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_order_adjustment_validated_rules ON public.order_adjustments;
CREATE TRIGGER trg_enforce_order_adjustment_validated_rules
  BEFORE INSERT OR UPDATE ON public.order_adjustments
  FOR EACH ROW EXECUTE FUNCTION public.enforce_order_adjustment_validated_rules();

GRANT EXECUTE ON FUNCTION public.resolve_expertise_sla_hours(TEXT)
  TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.resolve_retention_deadline(TEXT, TIMESTAMPTZ)
  TO authenticated, service_role;
