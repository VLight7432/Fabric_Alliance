ALTER TABLE public.production_capacities
  ADD COLUMN IF NOT EXISTS availability_source TEXT NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS availability_last_confirmed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS availability_stale_after_hours INTEGER NOT NULL DEFAULT 24;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'production_capacities_availability_source_check'
      AND conrelid = 'public.production_capacities'::regclass
  ) THEN
    ALTER TABLE public.production_capacities
      ADD CONSTRAINT production_capacities_availability_source_check
      CHECK (availability_source IN ('manual', 'erp', 'mes', 'api', 'iot'));
  END IF;
END
$$;

UPDATE public.production_capacities
SET availability_last_confirmed_at = updated_at;