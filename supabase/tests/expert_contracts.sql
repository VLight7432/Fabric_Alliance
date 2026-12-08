begin;

select plan(10);

select ok(
  to_regclass('public.expert_contracts') is not null,
  'expert contracts table exists'
);

select ok(
  to_regclass('public.expert_milestones') is not null,
  'expert milestones table exists'
);

select ok(
  to_regclass('public.expert_invoices') is not null,
  'expert invoices table exists'
);

select ok(
  to_regprocedure('public.create_expert_contract_from_proposal(uuid)') is not null,
  'contract creation function exists'
);

select ok(
  to_regprocedure('public.accept_expert_proposal_and_create_contract(uuid)') is not null,
  'atomic proposal acceptance function exists'
);

select ok(
  to_regprocedure('public.sign_expert_contract(uuid)') is not null,
  'contract signing function exists'
);

select ok(
  to_regprocedure('public.submit_expert_milestone(uuid,jsonb)') is not null,
  'milestone submission function exists'
);

select ok(
  to_regprocedure('public.review_expert_milestone(uuid,text)') is not null,
  'milestone review function exists'
);

select ok(
  has_function_privilege(
    'authenticated',
    'public.create_expert_contract_from_proposal(uuid)',
    'EXECUTE'
  ),
  'authenticated users can invoke contract creation with server checks'
);

select ok(
  exists (
    select 1
    from pg_policy
    where polname = 'expert_contracts_select_parties'
      and polrelid = 'public.expert_contracts'::regclass
  ),
  'expert contract access is limited to parties'
);

select * from finish();
rollback;
