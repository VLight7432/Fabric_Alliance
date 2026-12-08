CREATE TABLE IF NOT EXISTS public.expert_contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mission_id UUID NOT NULL UNIQUE REFERENCES public.missions(id) ON DELETE RESTRICT,
  proposal_id UUID NOT NULL UNIQUE REFERENCES public.mission_proposals(id) ON DELETE RESTRICT,
  buyer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  expert_id UUID NOT NULL REFERENCES public.experts(id) ON DELETE RESTRICT,
  version TEXT NOT NULL DEFAULT 'expertise-pilot-1.0',
  status TEXT NOT NULL DEFAULT 'pending_signature'
    CHECK (status IN ('pending_signature', 'active', 'in_progress', 'completed', 'terminated')),
  total_cents BIGINT NOT NULL CHECK (total_cents > 0),
  commission_cents BIGINT NOT NULL CHECK (commission_cents >= 0),
  net_cents BIGINT NOT NULL CHECK (net_cents >= 0),
  terms JSONB NOT NULL DEFAULT '{}'::jsonb,
  buyer_signed_at TIMESTAMPTZ,
  expert_signed_at TIMESTAMPTZ,
  effective_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.expert_milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES public.expert_contracts(id) ON DELETE RESTRICT,
  sequence INTEGER NOT NULL CHECK (sequence > 0),
  title TEXT NOT NULL,
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  due_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'planned'
    CHECK (status IN ('planned', 'submitted', 'approved', 'rejected', 'paid')),
  deliverables JSONB NOT NULL DEFAULT '{}'::jsonb,
  submitted_at TIMESTAMPTZ,
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  paid_at TIMESTAMPTZ,
  UNIQUE (contract_id, sequence)
);

CREATE INDEX IF NOT EXISTS idx_expert_contracts_parties
  ON public.expert_contracts(buyer_id, expert_id, status);
CREATE INDEX IF NOT EXISTS idx_expert_milestones_contract
  ON public.expert_milestones(contract_id, sequence);

ALTER TABLE public.expert_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expert_milestones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.expert_contracts, public.expert_milestones FROM anon;
GRANT SELECT ON public.expert_contracts, public.expert_milestones TO authenticated;

CREATE POLICY expert_contracts_select_parties ON public.expert_contracts
  FOR SELECT TO authenticated
  USING (auth.uid() IN (buyer_id, expert_id));
CREATE POLICY expert_milestones_select_parties ON public.expert_milestones
  FOR SELECT TO authenticated
  USING (contract_id IN (
    SELECT id FROM public.expert_contracts WHERE auth.uid() IN (buyer_id, expert_id)
  ));
CREATE OR REPLACE FUNCTION public.create_expert_contract_from_proposal(p_proposal_id UUID)
RETURNS public.expert_contracts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  proposal_row public.mission_proposals%ROWTYPE;
  mission_row public.missions%ROWTYPE;
  contract_row public.expert_contracts%ROWTYPE;
  total BIGINT;
BEGIN
  SELECT * INTO proposal_row
  FROM public.mission_proposals
  WHERE id = p_proposal_id AND status = 'accepted';
  IF proposal_row.id IS NULL THEN
    RAISE EXCEPTION 'accepted expert proposal required';
  END IF;

  SELECT * INTO mission_row FROM public.missions WHERE id = proposal_row.mission_id;
  IF mission_row.buyer_id <> auth.uid() THEN
    RAISE EXCEPTION 'only the mission buyer can create the expert contract';
  END IF;

  SELECT * INTO contract_row FROM public.expert_contracts WHERE proposal_id = p_proposal_id;
  IF contract_row.id IS NOT NULL THEN
    RETURN contract_row;
  END IF;

  total := COALESCE(proposal_row.rate_cents, 0);
  IF total <= 0 THEN
    RAISE EXCEPTION 'accepted proposal amount must be positive';
  END IF;

  INSERT INTO public.expert_contracts (
    mission_id, proposal_id, buyer_id, expert_id, total_cents,
    commission_cents, net_cents, terms
  )
  VALUES (
    mission_row.id,
    proposal_row.id,
    mission_row.buyer_id,
    proposal_row.expert_id,
    total,
    round(total * 0.17),
    total - round(total * 0.17),
    jsonb_build_object(
      'basis', 'expertise-pilot-1.0',
      'commission_rate', 0.17,
      'acceptance_criteria', mission_row.details ->> 'acceptanceCriteria',
      'payment_plan', mission_row.details ->> 'paymentMilestones',
      'legal_status', 'cadre neutre à valider'
    )
  )
  RETURNING * INTO contract_row;

  INSERT INTO public.expert_milestones (
    contract_id, sequence, title, amount_cents, due_at, deliverables
  )
  VALUES (
    contract_row.id,
    1,
    'Livrables contractuels',
    total,
    COALESCE(mission_row.deadline::timestamptz, now() + interval '30 days'),
    jsonb_build_object(
      'expected', mission_row.details ->> 'deliverables',
      'success_metrics', mission_row.details ->> 'successMetrics'
    )
  );

  UPDATE public.missions
  SET status = 'in_progress', expert_id = proposal_row.expert_id, updated_at = now()
  WHERE id = mission_row.id;

  RETURN contract_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.sign_expert_contract(p_contract_id UUID)
RETURNS public.expert_contracts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  contract_row public.expert_contracts%ROWTYPE;
BEGIN
  SELECT * INTO contract_row FROM public.expert_contracts
  WHERE id = p_contract_id AND auth.uid() IN (buyer_id, expert_id)
  FOR UPDATE;
  IF contract_row.id IS NULL THEN
    RAISE EXCEPTION 'expert contract not found or inaccessible';
  END IF;

  IF auth.uid() = contract_row.buyer_id THEN
    contract_row.buyer_signed_at := now();
  ELSE
    contract_row.expert_signed_at := now();
  END IF;
  IF contract_row.buyer_signed_at IS NOT NULL AND contract_row.expert_signed_at IS NOT NULL THEN
    contract_row.status := 'active';
    contract_row.effective_at := COALESCE(contract_row.effective_at, now());
  END IF;

  UPDATE public.expert_contracts
  SET buyer_signed_at = contract_row.buyer_signed_at,
      expert_signed_at = contract_row.expert_signed_at,
      status = contract_row.status,
      effective_at = contract_row.effective_at,
      updated_at = now()
  WHERE id = contract_row.id
  RETURNING * INTO contract_row;
  RETURN contract_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_expert_milestone(
  p_milestone_id UUID,
  p_deliverables JSONB DEFAULT '{}'::jsonb
)
RETURNS public.expert_milestones
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  milestone_row public.expert_milestones%ROWTYPE;
BEGIN
  SELECT m.* INTO milestone_row
  FROM public.expert_milestones m
  JOIN public.expert_contracts c ON c.id = m.contract_id
  WHERE m.id = p_milestone_id AND c.expert_id = auth.uid()
    AND c.status IN ('active', 'in_progress')
  FOR UPDATE;
  IF milestone_row.id IS NULL THEN
    RAISE EXCEPTION 'expert milestone not found or contract inactive';
  END IF;
  UPDATE public.expert_milestones
  SET status = 'submitted', deliverables = p_deliverables,
      submitted_at = now()
  WHERE id = milestone_row.id
  RETURNING * INTO milestone_row;
  UPDATE public.expert_contracts SET status = 'in_progress', updated_at = now()
  WHERE id = milestone_row.contract_id AND status = 'active';
  RETURN milestone_row;
END;
$$;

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
  IF p_status = 'approved' AND NOT EXISTS (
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
  RETURN milestone_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.accept_expert_proposal_and_create_contract(p_proposal_id UUID)
RETURNS public.expert_contracts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  proposal_row public.mission_proposals%ROWTYPE;
  contract_row public.expert_contracts%ROWTYPE;
BEGIN
  SELECT * INTO proposal_row
  FROM public.mission_proposals
  WHERE id = p_proposal_id
  FOR UPDATE;
  IF proposal_row.id IS NULL THEN
    RAISE EXCEPTION 'expert proposal not found';
  END IF;
  SELECT * INTO contract_row
  FROM public.expert_contracts
  WHERE proposal_id = p_proposal_id;
  IF contract_row.id IS NOT NULL THEN
    RETURN contract_row;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.missions
    WHERE id = proposal_row.mission_id AND buyer_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'only the mission buyer can accept the expert proposal';
  END IF;
  IF proposal_row.status <> 'accepted' THEN
    UPDATE public.mission_proposals
    SET status = 'accepted',
        decided_by = auth.uid(),
        decided_at = now()
    WHERE id = p_proposal_id;
  END IF;
  RETURN public.create_expert_contract_from_proposal(p_proposal_id);
END;
$$;

REVOKE ALL ON FUNCTION public.create_expert_contract_from_proposal(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sign_expert_contract(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submit_expert_milestone(UUID, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.review_expert_milestone(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.accept_expert_proposal_and_create_contract(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_expert_contract_from_proposal(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sign_expert_contract(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_expert_milestone(UUID, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_expert_milestone(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_expert_proposal_and_create_contract(UUID) TO authenticated;