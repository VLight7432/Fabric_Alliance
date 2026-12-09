REVOKE INSERT, UPDATE ON public.machine_connectors FROM authenticated;
DROP POLICY IF EXISTS machine_connectors_insert_own ON public.machine_connectors;
DROP POLICY IF EXISTS machine_connectors_update_own ON public.machine_connectors;

CREATE TABLE public.machine_connector_sync_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connector_id UUID NOT NULL REFERENCES public.machine_connectors(id) ON DELETE CASCADE,
  request_id TEXT NOT NULL CHECK (char_length(request_id) BETWEEN 8 AND 120),
  status TEXT NOT NULL CHECK (status IN ('accepted', 'partial', 'rejected')),
  accepted_count INTEGER NOT NULL DEFAULT 0 CHECK (accepted_count >= 0),
  skipped_count INTEGER NOT NULL DEFAULT 0 CHECK (skipped_count >= 0),
  error_code TEXT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (connector_id, request_id)
);

CREATE INDEX machine_connector_sync_events_connector_idx
  ON public.machine_connector_sync_events(connector_id, received_at DESC);

ALTER TABLE public.machine_connector_sync_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.machine_connector_sync_events FROM anon;
GRANT SELECT ON public.machine_connector_sync_events TO authenticated;

CREATE POLICY machine_connector_sync_events_select_own
  ON public.machine_connector_sync_events FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.machine_connectors connector
      WHERE connector.id = machine_connector_sync_events.connector_id
        AND connector.supplier_id = auth.uid()
    )
  );