CREATE TABLE IF NOT EXISTS public.tax_rules (
  country_code TEXT PRIMARY KEY CHECK (country_code ~ '^[A-Z]{2}$'),
  rule_version TEXT NOT NULL,
  standard_rate NUMERIC(5,2) NOT NULL CHECK (standard_rate >= 0 AND standard_rate <= 100),
  supports_zero_rate BOOLEAN NOT NULL DEFAULT false,
  supports_reverse_charge BOOLEAN NOT NULL DEFAULT false,
  effective_at TIMESTAMPTZ NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true
);

ALTER TABLE public.tax_rules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tax_rules FROM anon;
GRANT SELECT ON public.tax_rules TO authenticated, service_role;
CREATE POLICY tax_rules_select_authenticated
  ON public.tax_rules FOR SELECT TO authenticated
  USING (active = true);

INSERT INTO public.tax_rules (
  country_code, rule_version, standard_rate, supports_zero_rate,
  supports_reverse_charge, effective_at
)
VALUES
  ('BE', '2026.1', 21, true, true, now()),
  ('DE', '2026.1', 19, true, true, now()),
  ('ES', '2026.1', 21, true, true, now()),
  ('FR', '2026.1', 20, true, true, now()),
  ('IT', '2026.1', 22, true, true, now()),
  ('NL', '2026.1', 21, true, true, now())
ON CONFLICT (country_code) DO UPDATE SET
  rule_version = EXCLUDED.rule_version,
  standard_rate = EXCLUDED.standard_rate,
  supports_zero_rate = EXCLUDED.supports_zero_rate,
  supports_reverse_charge = EXCLUDED.supports_reverse_charge,
  effective_at = EXCLUDED.effective_at,
  active = true;

CREATE OR REPLACE FUNCTION public.enforce_invoice_tax_context()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  tax_rule public.tax_rules%ROWTYPE;
BEGIN
  IF NEW.tax_country IS NULL OR length(trim(NEW.tax_country)) <> 2 THEN
    RAISE EXCEPTION 'invoice tax country must be an ISO 3166-1 alpha-2 code';
  END IF;
  NEW.tax_country := upper(trim(NEW.tax_country));
  SELECT * INTO tax_rule
  FROM public.tax_rules
  WHERE country_code = NEW.tax_country AND active = true;
  IF tax_rule.country_code IS NULL THEN
    RAISE EXCEPTION 'no active tax rule for country: %', NEW.tax_country;
  END IF;
  NEW.tax_rule_version := tax_rule.rule_version;
  IF NEW.vat_rate = 0 THEN
    IF NOT tax_rule.supports_zero_rate
       OR NULLIF(trim(NEW.tax_exemption_reason), '') IS NULL THEN
      RAISE EXCEPTION 'zero VAT requires a supported exemption reason';
    END IF;
  ELSIF NEW.vat_rate IS DISTINCT FROM tax_rule.standard_rate THEN
    RAISE EXCEPTION 'VAT rate does not match active tax rule for country';
  ELSIF NULLIF(trim(NEW.tax_exemption_reason), '') IS NOT NULL THEN
    RAISE EXCEPTION 'tax exemption reason is only valid with zero VAT';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.penalty_policies (
  code TEXT PRIMARY KEY,
  version TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'pilot', 'active', 'retired')),
  daily_rate NUMERIC(8,6) NOT NULL CHECK (daily_rate >= 0 AND daily_rate <= 1),
  cap_rate NUMERIC(8,6) NOT NULL CHECK (cap_rate >= 0 AND cap_rate <= 1),
  effective_at TIMESTAMPTZ NOT NULL,
  terms JSONB NOT NULL DEFAULT '{}'::jsonb
);

ALTER TABLE public.penalty_policies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.penalty_policies FROM anon;
GRANT SELECT ON public.penalty_policies TO authenticated, service_role;
CREATE POLICY penalty_policies_select_authenticated
  ON public.penalty_policies FOR SELECT TO authenticated
  USING (status IN ('pilot', 'active'));

INSERT INTO public.penalty_policies (
  code, version, status, daily_rate, cap_rate, effective_at, terms
)
VALUES (
  'late_delivery_v1', '2026.1', 'pilot', 0.005, 0.10, now(),
  '{"requires_contract_confirmation": true}'::jsonb
)
ON CONFLICT (code) DO NOTHING;

CREATE OR REPLACE FUNCTION public.calculate_late_penalty(
  p_gmv_cents BIGINT,
  p_days_late INTEGER,
  p_policy_code TEXT DEFAULT 'late_delivery_v1'
)
RETURNS BIGINT
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  policy_row public.penalty_policies%ROWTYPE;
  rate NUMERIC;
BEGIN
  IF p_gmv_cents < 0 OR p_days_late < 0 THEN
    RAISE EXCEPTION 'GMV and delay must be non-negative';
  END IF;
  SELECT * INTO policy_row
  FROM public.penalty_policies
  WHERE code = p_policy_code AND status IN ('pilot', 'active')
    AND effective_at <= now();
  IF policy_row.code IS NULL THEN
    RAISE EXCEPTION 'penalty policy is not active: %', p_policy_code;
  END IF;
  rate := LEAST(policy_row.daily_rate * p_days_late, policy_row.cap_rate);
  RETURN round(p_gmv_cents * rate)::BIGINT;
END;
$$;

GRANT EXECUTE ON FUNCTION public.calculate_late_penalty(BIGINT, INTEGER, TEXT)
  TO authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.capacity_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slot_id UUID NOT NULL REFERENCES public.capacity_slots(id) ON DELETE RESTRICT,
  supplier_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  case_id UUID REFERENCES public.industrial_cases(id) ON DELETE SET NULL,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  units INTEGER NOT NULL CHECK (units > 0),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'released', 'consumed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  released_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_capacity_reservations_slot
  ON public.capacity_reservations(slot_id, status);
CREATE INDEX IF NOT EXISTS idx_capacity_reservations_case
  ON public.capacity_reservations(case_id);

ALTER TABLE public.capacity_reservations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.capacity_reservations FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.capacity_reservations TO authenticated;
CREATE POLICY capacity_reservations_select_parties
  ON public.capacity_reservations FOR SELECT TO authenticated
  USING (
    supplier_id = auth.uid()
    OR case_id IN (SELECT id FROM public.industrial_cases WHERE buyer_id = auth.uid())
  );
CREATE POLICY capacity_reservations_insert_supplier
  ON public.capacity_reservations FOR INSERT TO authenticated
  WITH CHECK (supplier_id = auth.uid());
CREATE POLICY capacity_reservations_update_supplier
  ON public.capacity_reservations FOR UPDATE TO authenticated
  USING (supplier_id = auth.uid())
  WITH CHECK (supplier_id = auth.uid());

CREATE OR REPLACE FUNCTION public.create_capacity_reservation(
  p_slot_id UUID,
  p_units INTEGER,
  p_case_id UUID DEFAULT NULL,
  p_order_id UUID DEFAULT NULL
)
RETURNS public.capacity_reservations
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  slot_row public.capacity_slots;
  reservation public.capacity_reservations;
BEGIN
  IF auth.uid() IS NULL OR p_units IS NULL OR p_units <= 0 THEN
    RAISE EXCEPTION 'authenticated user and positive units are required';
  END IF;
  SELECT * INTO slot_row
  FROM public.capacity_slots
  WHERE id = p_slot_id AND supplier_id = auth.uid()
    AND status IN ('open', 'held')
  FOR UPDATE;
  IF slot_row.id IS NULL THEN
    RAISE EXCEPTION 'capacity slot not found or not owned by current supplier';
  END IF;
  IF slot_row.reserved_units + p_units > slot_row.capacity_units THEN
    RAISE EXCEPTION 'capacity slot has insufficient remaining units';
  END IF;
  UPDATE public.capacity_slots
  SET reserved_units = reserved_units + p_units,
      status = CASE WHEN reserved_units + p_units = capacity_units
        THEN 'held' ELSE status END,
      updated_at = now()
  WHERE id = p_slot_id;
  INSERT INTO public.capacity_reservations (slot_id, supplier_id, case_id, order_id, units)
  VALUES (p_slot_id, auth.uid(), p_case_id, p_order_id, p_units)
  RETURNING * INTO reservation;
  RETURN reservation;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_capacity_reservation(UUID, INTEGER, UUID, UUID)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.release_capacity_reservation(p_reservation_id UUID)
RETURNS public.capacity_reservations
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  reservation public.capacity_reservations;
BEGIN
  SELECT * INTO reservation
  FROM public.capacity_reservations
  WHERE id = p_reservation_id AND supplier_id = auth.uid()
    AND status = 'active'
  FOR UPDATE;
  IF reservation.id IS NULL THEN
    RAISE EXCEPTION 'active reservation not found or not owned by supplier';
  END IF;
  UPDATE public.capacity_slots
  SET reserved_units = reserved_units - reservation.units,
      status = CASE WHEN status = 'held' THEN 'open' ELSE status END,
      updated_at = now()
  WHERE id = reservation.slot_id;
  UPDATE public.capacity_reservations
  SET status = 'released', released_at = now()
  WHERE id = reservation.id
  RETURNING * INTO reservation;
  RETURN reservation;
END;
$$;

GRANT EXECUTE ON FUNCTION public.release_capacity_reservation(UUID) TO authenticated;

CREATE TABLE IF NOT EXISTS public.stripe_refund_reconciliations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  adjustment_id UUID NOT NULL UNIQUE REFERENCES public.order_adjustments(id) ON DELETE RESTRICT,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  stripe_refund_id TEXT NOT NULL UNIQUE,
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'succeeded', 'failed')),
  last_event_at TIMESTAMPTZ,
  raw_event JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.stripe_refund_reconciliations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stripe_refund_reconciliations FROM anon;
GRANT SELECT ON public.stripe_refund_reconciliations TO authenticated, service_role;
CREATE POLICY stripe_refund_reconciliations_select_parties
  ON public.stripe_refund_reconciliations FOR SELECT TO authenticated
  USING (
    order_id IN (
      SELECT id FROM public.orders
      WHERE buyer_id = auth.uid() OR supplier_id = auth.uid()
         OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
    )
  );