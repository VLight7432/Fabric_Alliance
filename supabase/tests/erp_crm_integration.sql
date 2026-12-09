BEGIN;

SELECT plan(4);

SELECT has_table('public', 'integration_records', 'ERP CRM records table exists');

SELECT ok(
  EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'integration_records'
      AND policyname = 'integration_records_select_own'
  ),
  'ERP CRM records are protected by supplier ownership'
);

SELECT ok(
  EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname = 'integration_records_connector_id_resource_type_external_id_key'
  ),
  'ERP CRM records are unique per connector and external id'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1 FROM information_schema.role_table_grants
    WHERE table_schema = 'public'
      AND table_name = 'integration_records'
      AND grantee = 'anon'
      AND privilege_type = 'SELECT'
  ),
  'anonymous clients cannot read ERP CRM records'
);

SELECT * FROM finish();
ROLLBACK;
