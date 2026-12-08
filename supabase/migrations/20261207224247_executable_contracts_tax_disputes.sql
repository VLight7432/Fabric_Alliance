CREATE TABLE IF NOT EXISTS public.commercial_contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE RESTRICT,
  version TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'pending_signature', 'active', 'terminated')),
  terms JSONB NOT NULL DEFAULT '{}'::jsonb,
  buyer_signed_at TIMESTAMPTZ,
  supplier_signed_at TIMESTAMPTZ,
  effective_at TIMESTAMPTZ,
  terminated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_commercial_contracts_order
  ON public.commercial_contracts(order_id);

ALTER TABLE public.commercial_contracts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.commercial_contracts FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.commercial_contracts TO authenticated;

CREATE POLICY commercial_contracts_select_parties
  ON public.commercial_contracts FOR SELECT TO authenticated
  USING (
    order_id IN (
      SELECT id FROM public.orders
      WHERE buyer_id = auth.uid() OR supplier_id = auth.uid()
    )
  );

CREATE POLICY commercial_contracts_insert_buyer
  ON public.commercial_contracts FOR INSERT TO authenticated
  WITH CHECK (
    order_id IN (SELECT id FROM public.orders WHERE buyer_id = auth.uid())
  );

CREATE POLICY commercial_contracts_update_parties
  ON public.commercial_contracts FOR UPDATE TO authenticated
  USING (
    order_id IN (
      SELECT id FROM public.orders
      WHERE buyer_id = auth.uid() OR supplier_id = auth.uid()
    )
  )
  WITH CHECK (
    order_id IN (
      SELECT id FROM public.orders
      WHERE buyer_id = auth.uid() OR supplier_id = auth.uid()
    )
  );

CREATE OR REPLACE FUNCTION public.enforce_contract_signatures()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'active' THEN
    IF NEW.buyer_signed_at IS NULL OR NEW.supplier_signed_at IS NULL THEN
      RAISE EXCEPTION 'active contract requires both signatures';
    END IF;
    IF NEW.effective_at IS NULL THEN
      NEW.effective_at := now();
    END IF;
  END IF;
  IF NEW.status = 'terminated' AND NEW.terminated_at IS NULL THEN
    NEW.terminated_at := now();
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_contract_signatures
  ON public.commercial_contracts;
CREATE TRIGGER trg_enforce_contract_signatures
  BEFORE INSERT OR UPDATE ON public.commercial_contracts
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_contract_signatures();

ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS tax_country TEXT NOT NULL DEFAULT 'FR',
  ADD COLUMN IF NOT EXISTS tax_identifier TEXT,
  ADD COLUMN IF NOT EXISTS tax_rule_version TEXT NOT NULL DEFAULT '1.0',
  ADD COLUMN IF NOT EXISTS tax_exemption_reason TEXT;

CREATE OR REPLACE FUNCTION public.enforce_invoice_tax_context()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.tax_country IS NULL OR length(trim(NEW.tax_country)) <> 2 THEN
    RAISE EXCEPTION 'invoice tax country must be an ISO 3166-1 alpha-2 code';
  END IF;
  NEW.tax_country := upper(trim(NEW.tax_country));
  IF NEW.vat_rate = 0 AND NULLIF(trim(NEW.tax_exemption_reason), '') IS NULL THEN
    RAISE EXCEPTION 'zero VAT requires an exemption reason';
  END IF;
  IF NEW.vat_rate > 0 AND NULLIF(trim(NEW.tax_exemption_reason), '') IS NOT NULL THEN
    RAISE EXCEPTION 'tax exemption reason is only valid with zero VAT';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_invoice_tax_context ON public.invoices;
CREATE TRIGGER trg_enforce_invoice_tax_context
  BEFORE INSERT OR UPDATE ON public.invoices
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_invoice_tax_context();

CREATE TABLE IF NOT EXISTS public.order_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  kind TEXT NOT NULL CHECK (kind IN ('penalty', 'refund', 'retention', 'credit')),
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'proposed'
    CHECK (status IN ('proposed', 'approved', 'rejected', 'applied')),
  decided_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  decided_at TIMESTAMPTZ,
  stripe_refund_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_adjustments_order
  ON public.order_adjustments(order_id, created_at DESC);

ALTER TABLE public.order_adjustments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.order_adjustments FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.order_adjustments TO authenticated;

CREATE POLICY order_adjustments_select_parties
  ON public.order_adjustments FOR SELECT TO authenticated
  USING (
    order_id IN (
      SELECT id FROM public.orders
      WHERE buyer_id = auth.uid() OR supplier_id = auth.uid()
    )
  );

CREATE POLICY order_adjustments_insert_buyer
  ON public.order_adjustments FOR INSERT TO authenticated
  WITH CHECK (
    order_id IN (SELECT id FROM public.orders WHERE buyer_id = auth.uid())
  );

CREATE POLICY order_adjustments_update_buyer
  ON public.order_adjustments FOR UPDATE TO authenticated
  USING (order_id IN (SELECT id FROM public.orders WHERE buyer_id = auth.uid()))
  WITH CHECK (order_id IN (SELECT id FROM public.orders WHERE buyer_id = auth.uid()));

CREATE OR REPLACE FUNCTION public.enforce_order_adjustment()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  order_gmv BIGINT;
  existing_total BIGINT;
BEGIN
  SELECT gmv_cents INTO order_gmv FROM public.orders WHERE id = NEW.order_id;
  IF order_gmv IS NULL THEN
    RAISE EXCEPTION 'order not found for adjustment';
  END IF;

  SELECT COALESCE(sum(amount_cents), 0)
    INTO existing_total
  FROM public.order_adjustments
  WHERE order_id = NEW.order_id
    AND kind IN ('refund', 'credit', 'penalty')
    AND status IN ('approved', 'applied')
    AND id IS DISTINCT FROM NEW.id;

  IF NEW.status IN ('approved', 'applied')
     AND existing_total + NEW.amount_cents > order_gmv THEN
    RAISE EXCEPTION 'order adjustments exceed GMV';
  END IF;
  IF NEW.status IN ('approved', 'applied') THEN
    IF NEW.decided_by IS NULL OR NEW.decided_at IS NULL THEN
      RAISE EXCEPTION 'approved adjustment requires a decision record';
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_order_adjustment ON public.order_adjustments;
CREATE TRIGGER trg_enforce_order_adjustment
  BEFORE INSERT OR UPDATE ON public.order_adjustments
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_order_adjustment();