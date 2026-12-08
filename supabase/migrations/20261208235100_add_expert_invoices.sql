CREATE TABLE IF NOT EXISTS public.expert_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES public.expert_contracts(id) ON DELETE RESTRICT,
  milestone_id UUID NOT NULL UNIQUE REFERENCES public.expert_milestones(id) ON DELETE RESTRICT,
  buyer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  expert_id UUID NOT NULL REFERENCES public.experts(id) ON DELETE RESTRICT,
  number TEXT NOT NULL UNIQUE,
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  commission_cents BIGINT NOT NULL CHECK (commission_cents >= 0),
  net_amount_cents BIGINT NOT NULL CHECK (net_amount_cents >= 0),
  status TEXT NOT NULL DEFAULT 'issued'
    CHECK (status IN ('issued', 'paid', 'disputed', 'void')),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_expert_invoices_parties
  ON public.expert_invoices(buyer_id, expert_id, status);

ALTER TABLE public.expert_invoices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.expert_invoices FROM anon;
GRANT SELECT ON public.expert_invoices TO authenticated;

CREATE POLICY expert_invoices_select_parties
  ON public.expert_invoices FOR SELECT TO authenticated
  USING (auth.uid() IN (buyer_id, expert_id));

CREATE OR REPLACE FUNCTION public.issue_expert_invoice_for_milestone(
  p_milestone_id UUID
)
RETURNS public.expert_invoices
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  milestone_row public.expert_milestones%ROWTYPE;
  contract_row public.expert_contracts%ROWTYPE;
  invoice_row public.expert_invoices%ROWTYPE;
  commission BIGINT;
BEGIN
  SELECT * INTO milestone_row
  FROM public.expert_milestones
  WHERE id = p_milestone_id;
  SELECT * INTO contract_row
  FROM public.expert_contracts
  WHERE id = milestone_row.contract_id;
  IF milestone_row.id IS NULL OR contract_row.id IS NULL OR milestone_row.status <> 'approved' THEN
    RAISE EXCEPTION 'approved expert milestone required';
  END IF;

  SELECT * INTO invoice_row
  FROM public.expert_invoices
  WHERE milestone_id = p_milestone_id;
  IF invoice_row.id IS NOT NULL THEN
    RETURN invoice_row;
  END IF;

  commission := round(milestone_row.amount_cents * 0.17);
  INSERT INTO public.expert_invoices (
    contract_id, milestone_id, buyer_id, expert_id, number,
    amount_cents, commission_cents, net_amount_cents
  )
  VALUES (
    contract_row.id, milestone_row.id, contract_row.buyer_id, contract_row.expert_id,
    'EXP-' || to_char(now(), 'YYYYMMDDHH24MISSMS') || '-' || substr(milestone_row.id::text, 1, 8),
    milestone_row.amount_cents, commission, milestone_row.amount_cents - commission
  )
  RETURNING * INTO invoice_row;
  RETURN invoice_row;
END;
$$;

REVOKE ALL ON FUNCTION public.issue_expert_invoice_for_milestone(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.issue_expert_invoice_for_milestone(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.review_expert_milestone(
  p_milestone_id UUID,
  p_status TEXT
)
RETURNS public.expert_milestones
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  milestone_row public.expert_milestones%ROWTYPE;
BEGIN
  IF p_status NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'invalid expert milestone decision';
  END IF;
  SELECT m.* INTO milestone_row
  FROM public.expert_milestones m
  JOIN public.expert_contracts c ON c.id = m.contract_id
  WHERE m.id = p_milestone_id AND c.buyer_id = auth.uid()
  FOR UPDATE;
  IF milestone_row.id IS NULL OR milestone_row.status <> 'submitted' THEN
    RAISE EXCEPTION 'submitted expert milestone required';
  END IF;
  UPDATE public.expert_milestones
  SET status = p_status, reviewed_at = now(), reviewed_by = auth.uid()
  WHERE id = milestone_row.id
  RETURNING * INTO milestone_row;
  IF p_status = 'approved' THEN
    PERFORM public.issue_expert_invoice_for_milestone(milestone_row.id);
    IF NOT EXISTS (
      SELECT 1 FROM public.expert_milestones
      WHERE contract_id = milestone_row.contract_id AND status <> 'approved'
    ) THEN
      UPDATE public.expert_contracts
      SET status = 'completed', completed_at = now(), updated_at = now()
      WHERE id = milestone_row.contract_id;
      UPDATE public.missions m
      SET status = 'completed', completed_at = now(), updated_at = now()
      FROM public.expert_contracts c
      WHERE c.id = milestone_row.contract_id AND m.id = c.mission_id;
    END IF;
  END IF;
  RETURN milestone_row;
END;
$$;
