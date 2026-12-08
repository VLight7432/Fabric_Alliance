CREATE SCHEMA IF NOT EXISTS private;

CREATE OR REPLACE FUNCTION private.increment_production_need_proposals()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE production_needs
  SET proposal_count = COALESCE(proposal_count, 0) + 1
  WHERE id = NEW.need_id;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.increment_production_need_proposals() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_increment_production_need_proposals ON public.capacity_proposals;
CREATE TRIGGER trg_increment_production_need_proposals
  AFTER INSERT ON public.capacity_proposals
  FOR EACH ROW
  EXECUTE FUNCTION private.increment_production_need_proposals();