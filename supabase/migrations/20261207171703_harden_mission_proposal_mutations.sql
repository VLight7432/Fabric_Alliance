CREATE OR REPLACE FUNCTION public.enforce_mission_proposal_mutations()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  actor UUID := auth.uid();
  buyer UUID;
BEGIN
  IF actor IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.mission_id IS DISTINCT FROM OLD.mission_id
     OR NEW.expert_id IS DISTINCT FROM OLD.expert_id THEN
    RAISE EXCEPTION 'mission proposal ownership fields are immutable';
  END IF;

  SELECT buyer_id INTO buyer
  FROM public.missions
  WHERE id = OLD.mission_id;

  IF actor = OLD.expert_id THEN
    IF NEW.status IN ('accepted', 'rejected', 'shortlisted')
       AND NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'expert cannot decide its own mission proposal';
    END IF;
    IF NEW.rate_cents IS DISTINCT FROM OLD.rate_cents
       AND OLD.status <> 'pending' THEN
      RAISE EXCEPTION 'mission proposal rate cannot change after decision';
    END IF;
  ELSIF actor = buyer THEN
    IF NEW.rate_cents IS DISTINCT FROM OLD.rate_cents THEN
      RAISE EXCEPTION 'buyer cannot change expert proposal rate';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_mission_proposal_mutations ON public.mission_proposals;
CREATE TRIGGER trg_enforce_mission_proposal_mutations
  BEFORE UPDATE ON public.mission_proposals
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_mission_proposal_mutations();