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
  v_signer_role TEXT;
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
    v_signer_role := 'buyer';
  ELSIF auth.uid() = order_row.supplier_id THEN
    v_signer_role := 'supplier';
  ELSE
    RAISE EXCEPTION 'current user is not a contract party';
  END IF;

  terms_hash := encode(
    extensions.digest(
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
    contract_row.id, auth.uid(), v_signer_role, terms_hash,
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
        WHEN v_signer_role = 'buyer' THEN signature_row.signed_at
        ELSE c.buyer_signed_at
      END,
      supplier_signed_at = CASE
        WHEN v_signer_role = 'supplier' THEN signature_row.signed_at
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