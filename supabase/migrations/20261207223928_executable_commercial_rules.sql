CREATE SCHEMA IF NOT EXISTS private;

CREATE TABLE IF NOT EXISTS public.commercial_rule_versions (
  version TEXT PRIMARY KEY,
  effective_at TIMESTAMPTZ NOT NULL,
  commission_rate NUMERIC(6,5) NOT NULL CHECK (commission_rate >= 0 AND commission_rate <= 1),
  default_vat_rate NUMERIC(5,2) NOT NULL CHECK (default_vat_rate >= 0 AND default_vat_rate <= 100),
  payment_terms_days INTEGER NOT NULL CHECK (payment_terms_days >= 0),
  expertise_response_hours INTEGER NOT NULL CHECK (expertise_response_hours > 0),
  dispute_window_days INTEGER NOT NULL CHECK (dispute_window_days > 0),
  proposal_validity_days INTEGER NOT NULL CHECK (proposal_validity_days > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.commercial_rule_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.commercial_rule_versions FROM anon;
GRANT SELECT ON public.commercial_rule_versions TO authenticated;

INSERT INTO public.commercial_rule_versions (
  version,
  effective_at,
  commission_rate,
  default_vat_rate,
  payment_terms_days,
  expertise_response_hours,
  dispute_window_days,
  proposal_validity_days
)
VALUES ('1.0', now(), 0.17, 20, 30, 48, 30, 30)
ON CONFLICT (version) DO NOTHING;

CREATE OR REPLACE FUNCTION private.calculate_order_commercials(
  p_gmv_cents BIGINT,
  p_rule_version TEXT DEFAULT '1.0'
)
RETURNS TABLE (
  commission_cents BIGINT,
  net_cents BIGINT
)
LANGUAGE plpgsql
STABLE
SET search_path = public, private
AS $$
DECLARE
  rule_row public.commercial_rule_versions%ROWTYPE;
BEGIN
  IF p_gmv_cents < 0 THEN
    RAISE EXCEPTION 'GMV must be non-negative';
  END IF;

  SELECT *
    INTO rule_row
  FROM public.commercial_rule_versions
  WHERE version = p_rule_version
    AND effective_at <= now()
  ORDER BY effective_at DESC
  LIMIT 1;

  IF rule_row.version IS NULL THEN
    RAISE EXCEPTION 'commercial rule version not found: %', p_rule_version;
  END IF;

  commission_cents := round(p_gmv_cents * rule_row.commission_rate)::BIGINT;
  net_cents := p_gmv_cents - commission_cents;
  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_order_commercial_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, private
AS $$
DECLARE
  calculated RECORD;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT *
      INTO calculated
    FROM private.calculate_order_commercials(NEW.gmv_cents);

    NEW.commission_cents := calculated.commission_cents;
    NEW.net_cents := calculated.net_cents;
    RETURN NEW;
  END IF;

  IF NEW.gmv_cents IS DISTINCT FROM OLD.gmv_cents
     OR NEW.commission_cents IS DISTINCT FROM OLD.commission_cents
     OR NEW.net_cents IS DISTINCT FROM OLD.net_cents THEN
    RAISE EXCEPTION 'order commercial amounts are immutable';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_order_commercial_rules ON public.orders;
CREATE TRIGGER trg_enforce_order_commercial_rules
  BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_order_commercial_rules();

CREATE OR REPLACE FUNCTION public.enforce_invoice_totals()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  expected_vat BIGINT;
BEGIN
  IF NEW.net_amount_cents < 0 OR NEW.vat_rate < 0 THEN
    RAISE EXCEPTION 'invoice amounts and VAT rate must be non-negative';
  END IF;

  expected_vat := round(NEW.net_amount_cents * NEW.vat_rate / 100)::BIGINT;
  IF NEW.amount_cents IS DISTINCT FROM NEW.net_amount_cents + NEW.vat_amount_cents
     OR abs(NEW.vat_amount_cents - expected_vat) > 1 THEN
    RAISE EXCEPTION 'invoice totals do not match net amount and VAT rate';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_invoice_totals ON public.invoices;
CREATE TRIGGER trg_enforce_invoice_totals
  BEFORE INSERT OR UPDATE ON public.invoices
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_invoice_totals();