begin;

select plan(12);

select is(
  (select standard_rate from public.tax_rules where country_code = 'FR'),
  20::numeric,
  'France tax rule is versioned'
);
select is(
  (select standard_rate from public.tax_rules where country_code = 'DE'),
  19::numeric,
  'Germany tax rule is versioned'
);
select ok(to_regprocedure('public.calculate_late_penalty(bigint,integer,text)') is not null,
  'late penalty calculation is server-side');
select is(
  public.calculate_late_penalty(10000, 5, 'late_delivery_v1'),
  250::bigint,
  'pilot late penalty calculates daily rate'
);
select is(
  public.calculate_late_penalty(10000, 100, 'late_delivery_v1'),
  1000::bigint,
  'pilot late penalty respects its cap'
);
select ok(to_regprocedure('public.create_capacity_reservation(uuid,integer,uuid,uuid)') is not null,
  'linked capacity reservation function exists');
select ok(to_regprocedure('public.release_capacity_reservation(uuid)') is not null,
  'capacity release function exists');
select ok(to_regclass('public.capacity_reservations') is not null,
  'capacity reservations table exists');
select ok(to_regclass('public.stripe_refund_reconciliations') is not null,
  'Stripe refund reconciliation table exists');
select has_column('public', 'stripe_refund_reconciliations', 'stripe_refund_id',
  'refund reconciliation stores Stripe refund ID');
select ok((select count(*) from pg_policies
  where schemaname = 'public'
    and tablename = 'tax_rules'
    and policyname = 'tax_rules_select_authenticated') = 1,
  'tax rules are read-only to authenticated users');
select ok((select count(*) from pg_policies
  where schemaname = 'public'
    and tablename = 'capacity_reservations'
    and policyname = 'capacity_reservations_insert_supplier') = 1,
  'capacity reservations are supplier scoped');

select * from finish();
rollback;
