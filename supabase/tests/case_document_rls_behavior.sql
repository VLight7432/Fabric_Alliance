begin;

select plan(3);

do $$
declare
  buyer uuid := '44444444-4444-4444-8444-444444444444';
  supplier uuid := '55555555-5555-4555-8555-555555555555';
  outsider uuid := '66666666-6666-4666-8666-666666666666';
  case_id uuid := '77777777-7777-4777-8777-777777777777';
begin
  insert into auth.users (
    id, aud, role, email, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, email_confirmed_at
  )
  values
    (buyer, 'authenticated', 'authenticated', 'doc-buyer@example.com', '{}', '{}', now(), now(), now()),
    (supplier, 'authenticated', 'authenticated', 'doc-supplier@example.com', '{}', '{}', now(), now(), now()),
    (outsider, 'authenticated', 'authenticated', 'doc-outsider@example.com', '{}', '{}', now(), now(), now());

  update public.profiles
  set role = 'buyer', first_name = 'Document', last_name = 'Buyer', company = 'Document Buyer'
  where id = buyer;
  update public.profiles
  set role = 'supplier', first_name = 'Document', last_name = 'Supplier', company = 'Document Supplier'
  where id = supplier;
  update public.profiles
  set role = 'buyer', first_name = 'Document', last_name = 'Outsider', company = 'Document Outsider'
  where id = outsider;

  insert into public.industrial_cases (
    id, reference, buyer_id, supplier_id, title, status, payload
  )
  values (
    case_id, 'DOC-TEST-001', buyer, supplier, 'Document access test', 'published', '{}'::jsonb
  );

  insert into public.case_document_revisions (
    case_id, uploaded_by, name, revision, document_type, storage_path, metadata
  )
  values (
    case_id, supplier, 'quality.pdf', 'A', 'quality_evidence',
    case_id::text || '/' || supplier::text || '/quality.pdf', '{}'::jsonb
  );
end;
$$;

set local role authenticated;

select set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
select is(
  (select count(*)::integer from public.case_document_revisions where case_id = '77777777-7777-4777-8777-777777777777'),
  1,
  'buyer can read case documents'
);

select set_config('request.jwt.claim.sub', '55555555-5555-4555-8555-555555555555', true);
select is(
  (select count(*)::integer from public.case_document_revisions where case_id = '77777777-7777-4777-8777-777777777777'),
  1,
  'supplier can read case documents'
);

select set_config('request.jwt.claim.sub', '66666666-6666-4666-8666-666666666666', true);
select is(
  (select count(*)::integer from public.case_document_revisions where case_id = '77777777-7777-4777-8777-777777777777'),
  0,
  'outsider cannot read case documents'
);

select * from finish();
rollback;
