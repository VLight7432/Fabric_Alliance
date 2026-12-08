begin;

select plan(12);

do $$
declare
  buyer uuid := '12121212-1212-4121-8121-121212121212';
  expert uuid := '23232323-2323-4232-8232-232323232323';
  mission_id uuid := '34343434-3434-4343-8343-343434343434';
  proposal_id uuid := '45454545-4545-4454-8454-454545454545';
begin
  insert into auth.users (
    id, aud, role, email, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, email_confirmed_at
  )
  values
    (buyer, 'authenticated', 'authenticated', 'expert-contract-buyer@example.com', '{}', '{}', now(), now(), now()),
    (expert, 'authenticated', 'authenticated', 'expert-contract-expert@example.com', '{}', '{}', now(), now(), now());

  update public.profiles
  set role = 'buyer', company = 'Contract Buyer'
  where id = buyer;
  update public.profiles
  set role = 'expert', company = 'Contract Expert'
  where id = expert;

  insert into public.experts (id, title, domain)
  values (expert, 'Industrialisation', 'qualite');

  insert into public.missions (
    id, buyer_id, title, domain, description, budget_min, budget_max, status
  )
  values (
    mission_id, buyer, 'Audit pilote', 'qualite', 'Mission de test',
    100000, 100000, 'open'
  );

  perform set_config('request.jwt.claim.sub', expert::text, true);
  insert into public.mission_proposals (
    id, mission_id, expert_id, message, rate_cents, duration, status, details
  )
  values (
    proposal_id, mission_id, expert, 'Proposition test', 100000,
    '5 jours', 'pending', '{"deliverables":"Rapport final"}'
  );
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '12121212-1212-4121-8121-121212121212', true);

select throws_ok(
  $$ insert into public.expert_contracts (
       mission_id, proposal_id, buyer_id, expert_id, total_cents, commission_cents, net_cents
     ) values (
       '34343434-3434-4343-8343-343434343434',
       '45454545-4545-4454-8454-454545454545',
       '12121212-1212-4121-8121-121212121212',
       '23232323-2323-4232-8232-232323232323',
       100000, 17000, 83000
     ) $$,
  '42501', null,
  'contracts cannot be inserted directly'
);

select is(
  (select (public.accept_expert_proposal_and_create_contract(
    '45454545-4545-4454-8454-454545454545'
  )).status),
  'pending_signature',
  'buyer acceptance creates a pending signature contract'
);
select is(
  (select status::text from public.mission_proposals
   where id = '45454545-4545-4454-8454-454545454545'),
  'accepted',
  'proposal is accepted atomically'
);
select is(
  (select status::text from public.missions
   where id = '34343434-3434-4343-8343-343434343434'),
  'in_progress',
  'mission moves to in progress'
);
select is(
  (select commission_cents from public.expert_contracts
   where proposal_id = '45454545-4545-4454-8454-454545454545'),
  17000::bigint,
  'commission is calculated at 17 percent'
);

select set_config('request.jwt.claim.sub', '12121212-1212-4121-8121-121212121212', true);
select is(
  (select (public.sign_expert_contract(id)).status
   from public.expert_contracts
   where proposal_id = '45454545-4545-4454-8454-454545454545'),
  'pending_signature',
  'first signature keeps contract pending'
);

select set_config('request.jwt.claim.sub', '23232323-2323-4232-8232-232323232323', true);
select is(
  (select (public.sign_expert_contract(id)).status
   from public.expert_contracts
   where proposal_id = '45454545-4545-4454-8454-454545454545'),
  'active',
  'second signature activates contract'
);

select is(
  (select (public.submit_expert_milestone(id, '{"report":"submitted"}'::jsonb)).status
   from public.expert_milestones
   where contract_id = (select id from public.expert_contracts
                        where proposal_id = '45454545-4545-4454-8454-454545454545')),
  'submitted',
  'expert can submit a milestone after activation'
);

select set_config('request.jwt.claim.sub', '12121212-1212-4121-8121-121212121212', true);
select is(
  (select (public.review_expert_milestone(id, 'approved')).status
   from public.expert_milestones
   where contract_id = (select id from public.expert_contracts
                        where proposal_id = '45454545-4545-4454-8454-454545454545')),
  'approved',
  'buyer can approve a submitted milestone'
);
select is(
  (select status from public.expert_contracts
   where proposal_id = '45454545-4545-4454-8454-454545454545'),
  'completed',
  'approved final milestone completes the contract'
);
select is(
  (select count(*)::integer from public.expert_invoices
   where contract_id = (select id from public.expert_contracts
                        where proposal_id = '45454545-4545-4454-8454-454545454545')),
  1,
  'approved milestone creates an expert invoice'
);
select is(
  (select status::text from public.missions
   where id = '34343434-3434-4343-8343-343434343434'),
  'completed',
  'approved final milestone completes the mission'
);

select * from finish();
rollback;
