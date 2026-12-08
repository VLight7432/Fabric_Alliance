ALTER TABLE public.stripe_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.stripe_events FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.stripe_events TO service_role;