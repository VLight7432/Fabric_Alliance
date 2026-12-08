ALTER TABLE public.stripe_events
  ADD COLUMN IF NOT EXISTS processing_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS processed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_error TEXT,
  ADD COLUMN IF NOT EXISTS attempt_count INTEGER NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.claim_stripe_event(
  p_event_id TEXT,
  p_event_type TEXT,
  p_event_data JSONB
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  claimed BOOLEAN := FALSE;
BEGIN
  INSERT INTO public.stripe_events (id, type, data, processing_at, attempt_count)
  VALUES (p_event_id, p_event_type, p_event_data, now(), 1)
  ON CONFLICT (id) DO NOTHING;

  IF FOUND THEN
    RETURN TRUE;
  END IF;

  UPDATE public.stripe_events
  SET processing_at = now(),
      attempt_count = attempt_count + 1
  WHERE id = p_event_id
    AND processed = FALSE
    AND (processing_at IS NULL OR processing_at < now() - interval '5 minutes')
  RETURNING TRUE INTO claimed;

  RETURN COALESCE(claimed, FALSE);
END;
$$;

REVOKE ALL ON FUNCTION public.claim_stripe_event(TEXT, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_stripe_event(TEXT, TEXT, JSONB) TO service_role;
