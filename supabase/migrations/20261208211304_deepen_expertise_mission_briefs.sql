ALTER TABLE public.mission_proposals
  ADD COLUMN IF NOT EXISTS details JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_mission_proposals_details
  ON public.mission_proposals USING GIN (details);