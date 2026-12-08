begin;

select plan(18);

select has_column('public', 'production_needs', 'requirements', 'production needs keep structured requirements');
select has_column('public', 'capacity_proposals', 'details', 'capacity proposals keep structured details');
select has_column('public', 'missions', 'details', 'missions keep structured brief details');
select ok(
  exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'experts'
      and policyname = 'experts_insert_own'
  ),
  'experts can insert only their own catalog profile'
);
select ok(
  exists (
    select 1
    from pg_trigger
    where tgname = 'trg_increment_production_need_proposals'
      and not tgisinternal
  ),
  'capacity proposal counter trigger exists'
);
select ok(
  exists (
    select 1
    from pg_trigger
    where tgname = 'trg_enforce_order_mutations'
      and not tgisinternal
  ),
  'order mutation hardening trigger exists'
);
select ok(
  exists (
    select 1
    from pg_enum
    where enumtypid = 'public.order_status'::regtype
      and enumlabel = 'quality_control'
  ),
  'quality control is a valid order status'
);
select ok(
  exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private'
      and p.proname = 'increment_production_need_proposals'
  ),
  'proposal counter function is private'
);
select ok(
  exists (
    select 1
    from pg_trigger
    where tgname = 'trg_enforce_mission_proposal_mutations'
      and not tgisinternal
  ),
  'mission proposal hardening trigger exists'
);
select ok(
  to_regclass('public.invoices') is not null,
  'invoices table exists'
);
select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'invoices'
      and policyname = 'invoices_select_parties'
  ),
  'invoice parties select policy exists'
);
select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'invoices'
      and policyname = 'invoices_insert_supplier'
  ),
  'invoice supplier insert policy exists'
);
select ok(
  exists (
    select 1 from pg_trigger
    where tgname = 'trg_enforce_invoice_mutations'
      and not tgisinternal
  ),
  'invoice hardening trigger exists'
);
select ok(
  (select relrowsecurity from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = 'stripe_events'),
  'stripe events has RLS enabled'
);
select ok(
  not exists (
    select 1
    from information_schema.role_table_grants
    where table_schema = 'public'
      and table_name = 'stripe_events'
      and grantee in ('anon', 'authenticated')
  ),
  'stripe events is not exposed to API roles'
);
select ok(
  (select relrowsecurity from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = 'case_audit_log'),
  'audit log has RLS enabled'
);
select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'case_audit_log'
      and policyname = 'case_audit_log_insert_parties'
  ),
  'audit log insert is restricted to dossier parties'
);
select ok(
  not exists (
    select 1 from information_schema.role_table_grants
    where table_schema = 'public'
      and table_name = 'case_audit_log'
      and grantee = 'authenticated'
      and privilege_type in ('UPDATE', 'DELETE', 'TRUNCATE')
  ),
  'audit log cannot be modified by authenticated users'
);

select * from finish();
rollback;
