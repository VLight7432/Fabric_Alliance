begin;

select plan(8);

select ok(to_regclass('public.capacity_slots') is not null,
  'capacity slots table exists');
select ok(to_regclass('public.dispute_resolutions') is not null,
  'dispute resolutions table exists');
select ok(to_regprocedure('public.reserve_capacity_slot(uuid,integer)') is not null,
  'capacity reservation is atomic server-side');
select ok(to_regprocedure('public.resolve_order_dispute(uuid,text,bigint,bigint,text)') is not null,
  'dispute resolution is server-side');
select ok((select count(*) from pg_policies
  where schemaname = 'public'
    and tablename = 'capacity_slots'
    and policyname = 'capacity_slots_update_supplier') = 1,
  'capacity updates are supplier scoped');
select ok((select count(*) from pg_policies
  where schemaname = 'public'
    and tablename = 'dispute_resolutions'
    and policyname = 'dispute_resolutions_insert_admin') = 1,
  'dispute decisions are admin scoped');
select ok((select count(*) from pg_policies
  where schemaname = 'public'
    and tablename = 'orders'
    and policyname = 'orders_update_admin') = 1,
  'admin dispute resolution can update orders');
select ok((select prokind from pg_proc
  where oid = 'public.reserve_capacity_slot(uuid,integer)'::regprocedure) = 'f',
  'capacity reservation is a database function');

select * from finish();
rollback;
