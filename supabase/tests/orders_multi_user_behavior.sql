begin;

select plan(7);

do $$
declare
  buyer_one uuid := '88888888-8888-4888-8888-888888888888';
  buyer_two uuid := '99999999-9999-4999-8999-999999999999';
  supplier_one uuid := 'aaaaaaa1-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  supplier_two uuid := 'aaaaaaa2-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
  order_one uuid := 'bbbbbbb1-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
  order_two uuid := 'bbbbbbb2-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
begin
  insert into auth.users (
    id, aud, role, email, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, email_confirmed_at
  )
  values
    (buyer_one, 'authenticated', 'authenticated', 'buyer-one@example.com', '{}', '{}', now(), now(), now()),
    (buyer_two, 'authenticated', 'authenticated', 'buyer-two@example.com', '{}', '{}', now(), now(), now()),
    (supplier_one, 'authenticated', 'authenticated', 'supplier-one@example.com', '{}', '{}', now(), now(), now()),
    (supplier_two, 'authenticated', 'authenticated', 'supplier-two@example.com', '{}', '{}', now(), now(), now());

  update public.profiles
  set role = 'buyer', first_name = 'Buyer', last_name = 'One', company = 'Buyer One'
  where id = buyer_one;
  update public.profiles
  set role = 'buyer', first_name = 'Buyer', last_name = 'Two', company = 'Buyer Two'
  where id = buyer_two;
  update public.profiles
  set role = 'supplier', first_name = 'Supplier', last_name = 'One', company = 'Supplier One'
  where id = supplier_one;
  update public.profiles
  set role = 'supplier', first_name = 'Supplier', last_name = 'Two', company = 'Supplier Two'
  where id = supplier_two;

  insert into public.orders (
    id, reference, buyer_id, supplier_id, quantity,
    unit_price_cents, gmv_cents, commission_cents, net_cents, status
  )
  values
    (order_one, 'MULTI-ORDER-001', buyer_one, supplier_one, 1, 10000, 10000, 0, 10000, 'pending'),
    (order_two, 'MULTI-ORDER-002', buyer_two, supplier_two, 1, 20000, 20000, 0, 20000, 'pending');
end;
$$;

set local role authenticated;

select set_config('request.jwt.claim.sub', '88888888-8888-4888-8888-888888888888', true);
select is(
  (select count(*)::integer from public.orders),
  1,
  'buyer one sees only its order'
);

select set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999999', true);
select is(
  (select count(*)::integer from public.orders),
  1,
  'buyer two sees only its order'
);

select set_config('request.jwt.claim.sub', '88888888-8888-4888-8888-888888888888', true);
select throws_ok(
  $$ update public.orders set gmv_cents = 1 where id = 'bbbbbbb1-bbbb-4bbb-8bbb-bbbbbbbbbbb1' $$,
  '42501',
  null,
  'buyer cannot modify order amount through the Data API'
);

select set_config('request.jwt.claim.sub', 'aaaaaaa1-aaaa-4aaa-8aaa-aaaaaaaaaaa1', true);
select is(
  (select count(*)::integer from public.orders),
  1,
  'supplier one sees only its order'
);

select throws_ok(
  $$ update public.orders set status = 'accepted' where id = 'bbbbbbb1-bbbb-4bbb-8bbb-bbbbbbbbbbb1' $$,
  '42501',
  null,
  'supplier cannot mutate order state through the Data API'
);

select throws_ok(
  $$ update public.orders set status = 'shipped' where id = 'bbbbbbb1-bbbb-4bbb-8bbb-bbbbbbbbbbb1' $$,
  '42501',
  null,
  'supplier cannot bypass order state controls through the Data API'
);

select set_config('request.jwt.claim.sub', 'aaaaaaa2-aaaa-4aaa-8aaa-aaaaaaaaaaa2', true);
select is(
  (select count(*)::integer from public.orders where id = 'bbbbbbb1-bbbb-4bbb-8bbb-bbbbbbbbbbb1'),
  0,
  'supplier two cannot read supplier one order'
);

select * from finish();
rollback;
