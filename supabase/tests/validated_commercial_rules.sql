begin;

select plan(10);

select is(
  (select commission_cents from private.calculate_offer_commercials(10000, 'expertise')),
  1700::bigint,
  'expertise commission uses 17 percent'
);
select is(
  public.resolve_expertise_sla_hours('critical'),
  4,
  'critical expertise SLA is four hours'
);
select is(
  public.resolve_expertise_sla_hours('high'),
  24,
  'high expertise SLA is twenty-four hours'
);
select is(
  public.resolve_expertise_sla_hours('normal'),
  48,
  'normal expertise SLA is forty-eight hours'
);
select is(
  extract(year from age(public.resolve_retention_deadline('evidence'), now()))::integer,
  5,
  'evidence retention is five years'
);
select is(
  extract(year from age(public.resolve_retention_deadline('contract'), now()))::integer,
  10,
  'contract retention is ten years'
);
select is(
  extract(year from age(public.resolve_retention_deadline('invoice'), now()))::integer,
  10,
  'invoice retention is ten years'
);
select ok(
  exists (
    select 1 from pg_trigger
    where tgname = 'trg_enforce_order_adjustment_validated_rules'
  ),
  'validated adjustment trigger is installed'
);
select ok(
  to_regclass('public.commercial_offer_rules') is not null,
  'offer-specific commercial rules exist'
);
select ok(
  to_regclass('public.retention_policies') is not null,
  'retention policies exist'
);

select * from finish();
rollback;
