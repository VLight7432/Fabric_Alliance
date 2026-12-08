CREATE TABLE IF NOT EXISTS public.contract_signatures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES public.commercial_contracts(id) ON DELETE RESTRICT,
  signer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  signer_role TEXT NOT NULL CHECK (signer_role IN ('buyer', 'supplier')),
  terms_hash TEXT NOT NULL CHECK (terms_hash ~ '^[0-9a-f]{64}$'),
  signature_method TEXT NOT NULL DEFAULT 'clickwrap'
    CHECK (signature_method IN ('clickwrap', 'qualified_provider')),
  signed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (contract_id, signer_role)
);

CREATE INDEX IF NOT EXISTS idx_contract_signatures_contract
  ON public.contract_signatures(contract_id, signed_at);

ALTER TABLE public.contract_signatures ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contract_signatures FROM anon;
GRANT SELECT ON public.contract_signatures TO authenticated;

CREATE POLICY contract_signatures_select_parties
  ON public.contract_signatures FOR SELECT TO authenticated
  USING (
    contract_id IN (
      SELECT c.id
      FROM public.commercial_contracts c
      JOIN public.orders o ON o.id = c.order_id
      WHERE o.buyer_id = auth.uid()
         OR o.supplier_id = auth.uid()
         OR EXISTS (
           SELECT 1 FROM public.profiles p
           WHERE p.id = auth.uid() AND p.role = 'admin'
         )
    )
  );

CREATE OR REPLACE FUNCTION public.sign_commercial_contract(
  p_contract_id UUID,
  p_signature_method TEXT DEFAULT 'clickwrap',
  p_evidence JSONB DEFAULT '{}'::jsonb
)
RETURNS public.contract_signatures
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  contract_row public.commercial_contracts%ROWTYPE;
  order_row public.orders%ROWTYPE;
  signer_role TEXT;
  signature_row public.contract_signatures;
  terms_hash TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'authentication is required';
  END IF;
  IF p_signature_method NOT IN ('clickwrap', 'qualified_provider') THEN
    RAISE EXCEPTION 'unsupported signature method';
  END IF;

  SELECT * INTO contract_row
  FROM public.commercial_contracts
  WHERE id = p_contract_id
  FOR UPDATE;
  IF contract_row.id IS NULL THEN
    RAISE EXCEPTION 'contract not found';
  END IF;

  SELECT * INTO order_row
  FROM public.orders
  WHERE id = contract_row.order_id;
  IF auth.uid() = order_row.buyer_id THEN
    signer_role := 'buyer';
  ELSIF auth.uid() = order_row.supplier_id THEN
    signer_role := 'supplier';
  ELSE
    RAISE EXCEPTION 'current user is not a contract party';
  END IF;

  terms_hash := encode(
    digest(
      convert_to(contract_row.version || ':' || contract_row.terms::text, 'UTF8'),
      'sha256'
    ),
    'hex'
  );

  INSERT INTO public.contract_signatures (
    contract_id, signer_id, signer_role, terms_hash,
    signature_method, evidence
  )
  VALUES (
    contract_row.id, auth.uid(), signer_role, terms_hash,
    p_signature_method, COALESCE(p_evidence, '{}'::jsonb)
  )
  ON CONFLICT (contract_id, signer_role) DO UPDATE
    SET terms_hash = EXCLUDED.terms_hash,
        signature_method = EXCLUDED.signature_method,
        evidence = EXCLUDED.evidence,
        signed_at = now()
  RETURNING * INTO signature_row;

  UPDATE public.commercial_contracts c
  SET buyer_signed_at = CASE
        WHEN signer_role = 'buyer' THEN signature_row.signed_at
        ELSE c.buyer_signed_at
      END,
      supplier_signed_at = CASE
        WHEN signer_role = 'supplier' THEN signature_row.signed_at
        ELSE c.supplier_signed_at
      END,
      status = CASE
        WHEN EXISTS (
          SELECT 1 FROM public.contract_signatures s
          WHERE s.contract_id = c.id AND s.signer_role = 'buyer'
        ) AND EXISTS (
          SELECT 1 FROM public.contract_signatures s
          WHERE s.contract_id = c.id AND s.signer_role = 'supplier'
        ) THEN 'active'
        ELSE 'pending_signature'
      END
  WHERE c.id = contract_row.id;

  RETURN signature_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.sign_commercial_contract(UUID, TEXT, JSONB)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.enforce_contract_signatures()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  signature_count INTEGER;
BEGIN
  SELECT count(*) INTO signature_count
  FROM public.contract_signatures
  WHERE contract_id = NEW.id;

  IF NEW.status = 'active' AND signature_count < 2 THEN
    RAISE EXCEPTION 'active contract requires two server-recorded signatures';
  END IF;
  IF NEW.status = 'active' THEN
    IF NEW.buyer_signed_at IS NULL OR NEW.supplier_signed_at IS NULL THEN
      RAISE EXCEPTION 'active contract requires both signature timestamps';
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

CREATE TABLE IF NOT EXISTS public.invoice_tax_contexts (
  invoice_id UUID PRIMARY KEY REFERENCES public.invoices(id) ON DELETE RESTRICT,
  seller_country TEXT NOT NULL CHECK (seller_country ~ '^[A-Z]{2}$'),
  buyer_country TEXT NOT NULL CHECK (buyer_country ~ '^[A-Z]{2}$'),
  regime TEXT NOT NULL CHECK (
    regime IN ('domestic', 'intra_eu_reverse_charge', 'export_zero_rate')
  ),
  vat_rate NUMERIC(5,2) NOT NULL CHECK (vat_rate >= 0 AND vat_rate <= 100),
  rule_version TEXT NOT NULL,
  evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
  resolved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT
);

ALTER TABLE public.invoice_tax_contexts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.invoice_tax_contexts FROM anon;
GRANT SELECT ON public.invoice_tax_contexts TO authenticated;

CREATE POLICY invoice_tax_contexts_select_parties
  ON public.invoice_tax_contexts FOR SELECT TO authenticated
  USING (
    invoice_id IN (
      SELECT id FROM public.invoices
      WHERE supplier_id = auth.uid()
         OR buyer_id = auth.uid()
         OR EXISTS (
           SELECT 1 FROM public.profiles p
           WHERE p.id = auth.uid() AND p.role = 'admin'
         )
    )
  );

CREATE OR REPLACE FUNCTION public.resolve_invoice_tax_context(
  p_invoice_id UUID,
  p_seller_country TEXT,
  p_buyer_country TEXT,
  p_regime TEXT,
  p_vat_rate NUMERIC,
  p_evidence JSONB DEFAULT '{}'::jsonb
)
RETURNS public.invoice_tax_contexts
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  invoice_row public.invoices%ROWTYPE;
  rule_row public.tax_rules%ROWTYPE;
  context_row public.invoice_tax_contexts;
  eu_countries CONSTANT TEXT[] := ARRAY[
    'AT','BE','BG','HR','CY','CZ','DE','DK','EE','ES','FI','FR',
    'GR','HU','IE','IT','LT','LU','LV','MT','NL','PL','PT','RO',
    'SE','SI','SK'
  ];
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'authentication is required';
  END IF;
  IF p_seller_country !~ '^[A-Z]{2}$'
     OR p_buyer_country !~ '^[A-Z]{2}$' THEN
    RAISE EXCEPTION 'country codes must be ISO 3166-1 alpha-2';
  END IF;

  SELECT * INTO invoice_row
  FROM public.invoices
  WHERE id = p_invoice_id
    AND (supplier_id = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid() AND p.role = 'admin'
      ))
  FOR UPDATE;
  IF invoice_row.id IS NULL THEN
    RAISE EXCEPTION 'invoice not found or not editable by current user';
  END IF;

  SELECT * INTO rule_row
  FROM public.tax_rules
  WHERE country_code = p_seller_country AND active = true;
  IF rule_row.country_code IS NULL THEN
    RAISE EXCEPTION 'no active tax rule for seller country: %', p_seller_country;
  END IF;

  IF p_regime = 'domestic' THEN
    IF p_seller_country <> p_buyer_country
       OR p_vat_rate IS DISTINCT FROM rule_row.standard_rate THEN
      RAISE EXCEPTION 'domestic regime requires same countries and standard VAT';
    END IF;
  ELSIF p_regime = 'intra_eu_reverse_charge' THEN
    IF p_seller_country = p_buyer_country
       OR NOT (p_seller_country = ANY(eu_countries))
       OR NOT (p_buyer_country = ANY(eu_countries))
       OR NOT rule_row.supports_reverse_charge
       OR p_vat_rate <> 0 THEN
      RAISE EXCEPTION 'invalid intra-EU reverse-charge context';
    END IF;
  ELSIF p_regime = 'export_zero_rate' THEN
    IF p_buyer_country = ANY(eu_countries) OR p_vat_rate <> 0 THEN
      RAISE EXCEPTION 'invalid export zero-rate context';
    END IF;
  ELSE
    RAISE EXCEPTION 'unsupported tax regime: %', p_regime;
  END IF;

  INSERT INTO public.invoice_tax_contexts (
    invoice_id, seller_country, buyer_country, regime, vat_rate,
    rule_version, evidence, resolved_by
  )
  VALUES (
    invoice_row.id, p_seller_country, p_buyer_country, p_regime, p_vat_rate,
    rule_row.rule_version, COALESCE(p_evidence, '{}'::jsonb), auth.uid()
  )
  ON CONFLICT (invoice_id) DO UPDATE
    SET seller_country = EXCLUDED.seller_country,
        buyer_country = EXCLUDED.buyer_country,
        regime = EXCLUDED.regime,
        vat_rate = EXCLUDED.vat_rate,
        rule_version = EXCLUDED.rule_version,
        evidence = EXCLUDED.evidence,
        resolved_at = now(),
        resolved_by = auth.uid()
  RETURNING * INTO context_row;

  RETURN context_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.resolve_invoice_tax_context(
  UUID, TEXT, TEXT, TEXT, NUMERIC, JSONB
) TO authenticated;