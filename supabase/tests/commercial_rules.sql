begin;

select plan(6);

select is(
  (select commission_cents from private.calculate_order_commercials(10000)),
  1700::bigint,
  'commission uses the versioned 17 percent rule'
);

select is(
  (select net_cents from private.calculate_order_commercials(10000)),
  8300::bigint,
  'supplier net amount is GMV less commission'
);

select is(
  (select default_vat_rate from public.commercial_rule_versions where version = '1.0'),
  20::numeric,
  'version 1.0 exposes the default VAT rate'
);

select is(
  (select dispute_window_days from public.commercial_rule_versions where version = '1.0'),
  30,
  'version 1.0 exposes the dispute window'
);

select throws_ok(
  $$ select * from private.calculate_order_commercials(-1) $$,
  'P0001',
  'GMV must be non-negative',
  'negative GMV is rejected'
);

select throws_ok(
  $$ select * from private.calculate_order_commercials(10000, 'missing') $$,
  'P0001',
  'commercial rule version not found: missing',
  'unknown rule versions are rejected'
);

select * from finish();
rollback;
