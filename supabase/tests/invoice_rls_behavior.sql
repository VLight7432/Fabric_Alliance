begin;

select plan(5);

do $$
declare
  supplier uuid := '11111111-1111-4111-8111-111111111111';
  buyer uuid := '22222222-2222-4222-8222-222222222222';
  order_id uuid := '33333333-3333-4333-8333-333333333333';
begin
  insert into auth.users (
    id, aud, role, email, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, email_confirmed_at
  )
  values
    (supplier, 'authenticated', 'authenticated', 'supplier-test@example.com', '{}', '{}', now(), now(), now()),
    (buyer, 'authenticated', 'authenticated', 'buyer-test@example.com', '{}', '{}', now(), now(), now());

  update public.profiles
  set role = 'supplier', first_name = 'Test', last_name = 'Supplier', company = 'Supplier Test'
  where id = supplier;
  update public.profiles
  set role = 'buyer', first_name = 'Test', last_name = 'Buyer', company = 'Buyer Test'
  where id = buyer;

  insert into public.orders (
    id, reference, buyer_id, supplier_id, quantity,
    unit_price_cents, gmv_cents, commission_cents, net_cents, status
  )
  values (
    order_id, 'TEST-INVOICE-001', buyer, supplier, 1,
    10000, 10000, 0, 10000, 'shipped'
  );
end;
$$;

set local role authenticated;

select set_config(
  'request.jwt.claim.sub',
  '11111111-1111-4111-8111-111111111111',
  true
);

insert into public.invoices (
  number, order_id, supplier_id, buyer_id,
  amount_cents, net_amount_cents, vat_amount_cents, due_at
)
values (
  'FAC-TEST-001',
  '33333333-3333-4333-8333-333333333333',
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
  10000, 8333, 1667, now() + interval '30 days'
);

select is(
  (select count(*)::integer from public.invoices where number = 'FAC-TEST-001'),
  1,
  'supplier can issue an invoice for its shipped order'
);

select set_config(
  'request.jwt.claim.sub',
  '22222222-2222-4222-8222-222222222222',
  true
);

select is(
  (select count(*)::integer from public.invoices where number = 'FAC-TEST-001'),
  1,
  'buyer can read the related invoice'
);

select throws_ok(
  $$
    insert into public.invoices (
      number, order_id, supplier_id, buyer_id,
      amount_cents, net_amount_cents, vat_amount_cents
    )
    values (
      'FAC-TEST-002',
      '33333333-3333-4333-8333-333333333333',
      '22222222-2222-4222-8222-222222222222',
      '22222222-2222-4222-8222-222222222222',
      10000, 8333, 1667
    )
  $$,
  'P0001',
  null,
  'buyer cannot issue an invoice'
);

select set_config(
  'request.jwt.claim.sub',
  '11111111-1111-4111-8111-111111111111',
  true
);

select throws_ok(
  $$
    update public.invoices
    set amount_cents = 9000
    where number = 'FAC-TEST-001'
  $$,
  null,
  'invoice commercial amount is immutable'
);

select set_config(
  'request.jwt.claim.sub',
  '22222222-2222-4222-8222-222222222222',
  true
);

select is(
  (select count(*)::integer from public.invoices where supplier_id = '11111111-1111-4111-8111-111111111111'),
  1,
  'buyer sees only invoices in which it participates'
);

select * from finish();
rollback;
