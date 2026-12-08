begin;

select plan(14);

select ok(to_regclass('public.industrial_cases') is not null, 'industrial cases table exists');
select ok(to_regclass('public.case_proposals') is not null, 'case proposals table exists');
select ok(to_regclass('public.case_events') is not null, 'case events table exists');
select ok(to_regclass('public.case_document_revisions') is not null, 'document revisions table exists');
select ok(to_regclass('public.supplier_qualifications') is not null, 'supplier qualifications table exists');
select ok(to_regclass('public.quality_inspections') is not null, 'quality inspections table exists');
select ok(to_regclass('public.nonconformities') is not null, 'nonconformities table exists');
select ok(to_regclass('public.case_audit_log') is not null, 'case audit table exists');

select ok(
  (select relrowsecurity from pg_class where oid = 'public.industrial_cases'::regclass),
  'industrial cases has RLS enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.nonconformities'::regclass),
  'nonconformities has RLS enabled'
);
select ok(
  (select count(*) from pg_policies
   where schemaname = 'public'
     and tablename = 'industrial_cases'
     and policyname = 'industrial_cases_select_parties') = 1,
  'industrial cases party policy exists'
);
select ok(
  (select count(*) from pg_policies
   where schemaname = 'storage'
     and tablename = 'objects'
     and policyname = 'case_documents_storage_insert_parties') = 1,
  'private case document upload policy exists'
);
select ok(
  (select public = false from storage.buckets where id = 'case-documents'),
  'case document bucket is private'
);
select ok(
  (select count(*) from pg_publication_tables
   where pubname = 'supabase_realtime'
     and schemaname = 'public'
     and tablename in ('industrial_cases', 'case_events', 'case_proposals',
                       'quality_inspections', 'nonconformities')) = 5,
  'workflow control tables are in realtime publication'
);

select * from finish();
rollback;
