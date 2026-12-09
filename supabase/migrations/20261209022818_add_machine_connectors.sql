CREATE TABLE public.machine_connectors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 120),
  connector_type TEXT NOT NULL DEFAULT 'api'
    CHECK (connector_type IN ('api', 'erp', 'mes', 'opc_ua', 'mqtt', 'csv')),
  token_hash TEXT NOT NULL UNIQUE,
  token_prefix TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'revoked')),
  last_seen_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX machine_connectors_supplier_idx
  ON public.machine_connectors(supplier_id, status);

ALTER TABLE public.machine_connectors ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.machine_connectors FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.machine_connectors TO authenticated;

CREATE POLICY machine_connectors_select_own
  ON public.machine_connectors FOR SELECT TO authenticated
  USING (supplier_id = auth.uid());

CREATE POLICY machine_connectors_insert_own
  ON public.machine_connectors FOR INSERT TO authenticated
  WITH CHECK (supplier_id = auth.uid());

CREATE POLICY machine_connectors_update_own
  ON public.machine_connectors FOR UPDATE TO authenticated
  USING (supplier_id = auth.uid())
  WITH CHECK (supplier_id = auth.uid());

ALTER TABLE public.production_capacities
  ADD COLUMN IF NOT EXISTS connector_id UUID REFERENCES public.machine_connectors(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS external_machine_id TEXT;

CREATE UNIQUE INDEX production_capacities_connector_machine_idx
  ON public.production_capacities(connector_id, external_machine_id)
  WHERE connector_id IS NOT NULL AND external_machine_id IS NOT NULL;