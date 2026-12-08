begin;

select plan(14);

select ok(to_regclass('public.commercial_contracts') is not null,
  'commercial contracts table exists');
select ok(to_regclass('public.order_adjustments') is not null,
  'order adjustments table exists');
select has_column('public', 'invoices', 'tax_country',
  'invoices store tax country');
select has_column('public', 'invoices', 'tax_identifier',
  'invoices store tax identifier');
select has_column('public', 'invoices', 'tax_rule_version',
  'invoices store tax rule version');
select has_column('public', 'invoices', 'tax_exemption_reason',
  'invoices store tax exemption reason');
select ok(to_regprocedure('public.enforce_contract_signatures()') is not null,
  'contract signatures are enforced server-side');
select ok(to_regprocedure('public.enforce_invoice_tax_context()') is not null,
  'invoice tax context is enforced server-side');
select ok(to_regprocedure('public.enforce_order_adjustment()') is not null,
  'order adjustments are bounded server-side');
select ok((select count(*) from pg_policies
  where schemaname = 'public'
    and tablename = 'commercial_contracts'
    and policyname = 'commercial_contracts_select_parties') = 1,
  'commercial contracts have a parties select policy');
select ok(to_regclass('public.contract_signatures') is not null,
  'contract signature evidence table exists');
select ok(to_regprocedure('public.sign_commercial_contract(uuid,text,jsonb)') is not null,
  'contract signatures are created by a server function');
select ok(to_regclass('public.invoice_tax_contexts') is not null,
  'invoice tax context table exists');
select ok(to_regprocedure('public.resolve_invoice_tax_context(uuid,text,text,text,numeric,jsonb)') is not null,
  'invoice tax context is resolved by a server function');

select * from finish();
rollback;
