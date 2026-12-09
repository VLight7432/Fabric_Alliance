ALTER TABLE public.machine_connectors
  DROP CONSTRAINT machine_connectors_connector_type_check;

ALTER TABLE public.machine_connectors
  ADD CONSTRAINT machine_connectors_connector_type_check
  CHECK (connector_type IN ('api', 'erp', 'crm', 'mes', 'opc_ua', 'mqtt', 'csv'));

CREATE TABLE public.integration_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connector_id UUID NOT NULL REFERENCES public.machine_connectors(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('customer', 'contact', 'order', 'production_need')),
  external_id TEXT NOT NULL CHECK (char_length(external_id) BETWEEN 1 AND 160),
  payload JSONB NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  source_updated_at TIMESTAMPTZ,
  synced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (connector_id, resource_type, external_id)
);

CREATE INDEX integration_records_supplier_resource_idx
  ON public.integration_records(supplier_id, resource_type, synced_at DESC);

ALTER TABLE public.integration_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.integration_records FROM anon;
GRANT SELECT ON public.integration_records TO authenticated;

CREATE POLICY integration_records_select_own
  ON public.integration_records FOR SELECT TO authenticated
  USING (supplier_id = auth.uid());