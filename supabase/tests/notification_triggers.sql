begin;

select plan(10);

select ok(
  to_regprocedure('private.notify_suppliers_new_production_need()') is not null,
  'new production need notification function exists'
);
select ok(
  to_regprocedure('private.notify_buyers_new_expert_profile()') is not null,
  'new expert profile notification function exists'
);
select ok(
  exists (
    select 1 from pg_trigger
    where tgname = 'trg_notify_suppliers_new_production_need'
      and not tgisinternal
  ),
  'new production need notification trigger exists'
);
select ok(
  exists (
    select 1 from pg_trigger
    where tgname = 'trg_notify_suppliers_published_production_need'
      and not tgisinternal
  ),
  'published production need notification trigger exists'
);
select ok(
  exists (
    select 1 from pg_trigger
    where tgname = 'trg_notify_buyers_new_expert_profile'
      and not tgisinternal
  ),
  'new expert profile notification trigger exists'
);
select ok(
  exists (
    select 1 from pg_trigger
    where tgname = 'trg_notify_buyers_available_expert_profile'
      and not tgisinternal
  ),
  'expert availability notification trigger exists'
);
select ok(
  has_function_privilege(
    'authenticated',
    'private.notify_suppliers_new_production_need()',
    'EXECUTE'
  ) = false,
  'suppliers cannot execute the need notification function directly'
);
select ok(
  has_function_privilege(
    'authenticated',
    'private.notify_buyers_new_expert_profile()',
    'EXECUTE'
  ) = false,
  'buyers cannot execute the expert notification function directly'
);
select ok(
  exists (
    select 1 from pg_proc
    where oid = 'private.notify_suppliers_new_production_need()'::regprocedure
      and prosecdef
  ),
  'need notification runs with definer privileges'
);
select ok(
  exists (
    select 1 from pg_proc
    where oid = 'private.notify_buyers_new_expert_profile()'::regprocedure
      and prosecdef
  ),
  'expert notification runs with definer privileges'
);

select * from finish();
rollback;
