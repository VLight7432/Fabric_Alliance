begin;

select plan(7);

do $$
declare
  buyer uuid := '56565656-5656-4565-8565-565656565656';
  supplier uuid := '67676767-6767-4676-8676-676767676767';
  listing_id uuid := '78787878-7878-4787-8787-787878787878';
  order_id uuid := '89898989-8989-4898-8898-898989898989';
begin
  insert into auth.users (
    id, aud, role, email, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, email_confirmed_at
  )
  values
    (buyer, 'authenticated', 'authenticated', 'payment-buyer@example.com', '{}', '{}', now(), now(), now()),
    (supplier, 'authenticated', 'authenticated', 'payment-supplier@example.com', '{}', '{}', now(), now(), now());
  update public.profiles set role = 'buyer' where id = buyer;
  update public.profiles set role = 'supplier' where id = supplier;
  insert into public.listings (
    id, supplier_id, title, category, price_cents, stock, status
  ) values (
    listing_id, supplier, 'Stock test', 'test', 1000, 5, 'active'
  );
  insert into public.orders (
    id, reference, buyer_id, supplier_id, listing_id, quantity,
    unit_price_cents, gmv_cents, commission_cents, net_cents
  ) values (
    order_id, 'STOCK-TEST-001', buyer, supplier, listing_id, 2,
    1000, 2000, 340, 1660
  );
end;
$$;

set local role service_role;

select ok(
  public.reserve_listing_stock(
    '89898989-8989-4898-8898-898989898989',
    '78787878-7878-4787-8787-787878787878',
    2
  ),
  'stock reservation succeeds atomically'
);
select is(
  (select stock from public.listings where id = '78787878-7878-4787-8787-787878787878'),
  3,
  'reserved quantity is removed from available stock'
);
select ok(
  NOT public.reserve_listing_stock(
    '99999999-9999-4999-8999-999999999999',
    '78787878-7878-4787-8787-787878787878',
    4
  ),
  'overselling reservation is rejected'
);
select ok(
  public.release_listing_stock('89898989-8989-4898-8898-898989898989'),
  'failed payment can release stock'
);
select is(
  (select stock from public.listings where id = '78787878-7878-4787-8787-787878787878'),
  5,
  'released stock is restored'
);
select ok(
  public.claim_stripe_event('evt_test_integrity', 'payment_intent.succeeded', '{}'::jsonb),
  'first webhook attempt is claimed'
);
select ok(
  NOT public.claim_stripe_event('evt_test_integrity', 'payment_intent.succeeded', '{}'::jsonb),
  'duplicate webhook attempt is not claimed'
);

select * from finish();
rollback;
