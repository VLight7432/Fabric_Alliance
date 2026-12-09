BEGIN;

SELECT plan(3);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'production_capacities'
      AND column_name = 'availability_source'
  ),
  'capacity availability source is persisted'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'production_capacities'
      AND column_name = 'availability_last_confirmed_at'
  ),
  'capacity availability confirmation time is persisted'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'production_capacities'
      AND column_name = 'availability_stale_after_hours'
  ),
  'capacity availability expiry threshold is persisted'
);

SELECT * FROM finish();
ROLLBACK;
