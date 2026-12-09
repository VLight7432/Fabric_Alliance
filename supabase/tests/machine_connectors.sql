BEGIN;

SELECT plan(6);

SELECT has_table('public', 'machine_connectors', 'machine connectors table exists');

SELECT ok(
  EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'machine_connectors'
      AND policyname = 'machine_connectors_select_own'
  ),
  'connector rows are protected by an owner select policy'
);

SELECT ok(
  EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'production_capacities'
      AND column_name = 'connector_id'
  ),
  'capacities can be linked to a connector'
);

SELECT ok(
  EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'production_capacities'
      AND column_name = 'external_machine_id'
  ),
  'capacities can store an external machine identifier'
);

SELECT ok(
  EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname = 'production_capacities_connector_machine_idx'
  ),
  'external machine identifiers are unique per connector'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM information_schema.role_table_grants
    WHERE table_schema = 'public'
      AND table_name = 'machine_connectors'
      AND grantee = 'anon'
      AND privilege_type = 'SELECT'
  ),
  'anonymous clients cannot read connector credentials'
);

SELECT * FROM finish();
ROLLBACK;
