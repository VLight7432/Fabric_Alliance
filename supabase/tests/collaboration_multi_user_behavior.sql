begin;

select plan(8);

do $$
declare
  buyer_one uuid := '88888888-8888-4888-8888-888888888881';
  buyer_two uuid := '99999999-9999-4999-8999-999999999991';
  supplier_one uuid := 'aaaaaaa1-aaaa-4aaa-8aaa-aaaaaaaaaaa9';
  conversation_one uuid := 'ccccccc1-cccc-4ccc-8ccc-ccccccccccc9';
  conversation_two uuid := 'ccccccc2-cccc-4ccc-8ccc-ccccccccccc9';
begin
  insert into auth.users (
    id, aud, role, email, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, email_confirmed_at
  )
  values
      (buyer_one, 'authenticated', 'authenticated', 'collab-buyer-one@example.com', '{}', '{}', now(), now(), now()),
      (buyer_two, 'authenticated', 'authenticated', 'collab-buyer-two@example.com', '{}', '{}', now(), now(), now()),
      (supplier_one, 'authenticated', 'authenticated', 'collab-supplier-one@example.com', '{}', '{}', now(), now(), now());

  update public.profiles
  set role = 'buyer', first_name = 'Buyer', last_name = 'One', company = 'Collaboration Buyer One'
  where id = buyer_one;
  update public.profiles
  set role = 'buyer', first_name = 'Buyer', last_name = 'Two', company = 'Collaboration Buyer Two'
  where id = buyer_two;
  update public.profiles
  set role = 'supplier', first_name = 'Supplier', last_name = 'One', company = 'Collaboration Supplier One'
  where id = supplier_one;

  insert into public.conversations (
    id, participant1, participant2, context_type
  )
  values
    (conversation_one, buyer_one, supplier_one, 'order'),
    (conversation_two, buyer_two, supplier_one, 'order');

  insert into public.messages (conversation_id, sender_id, content)
  values
    (conversation_one, buyer_one, 'Private message one'),
    (conversation_two, buyer_two, 'Private message two');

  insert into public.notifications (user_id, type, title, body)
  values
    (buyer_one, 'message', 'Private notification one', 'Buyer one'),
    (buyer_two, 'message', 'Private notification two', 'Buyer two');
end;
$$;

set local role authenticated;

select set_config('request.jwt.claim.sub', '88888888-8888-4888-8888-888888888881', true);
select is(
  (select count(*)::integer from public.conversations),
  1,
  'buyer one sees only its conversations'
);
select is(
  (select count(*)::integer from public.messages),
  1,
  'buyer one sees only its messages'
);
select is(
  (select count(*)::integer from public.notifications),
  1,
  'buyer one sees only its notifications'
);
select throws_ok(
  $$ insert into public.messages (conversation_id, sender_id, content)
     values ('ccccccc1-cccc-4ccc-8ccc-ccccccccccc9',
             '99999999-9999-4999-8999-999999999991',
             'spoofed message') $$,
  '42501',
  null,
  'buyer one cannot spoof another sender'
);

select set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999991', true);
select is(
  (select count(*)::integer from public.conversations),
  1,
  'buyer two sees only its conversations'
);
select is(
  (select count(*)::integer from public.messages),
  1,
  'buyer two sees only its messages'
);
select is(
  (select count(*)::integer from public.notifications),
  1,
  'buyer two sees only its notifications'
);

select set_config('request.jwt.claim.sub', 'aaaaaaa1-aaaa-4aaa-8aaa-aaaaaaaaaaa9', true);
select throws_ok(
  $$ insert into public.conversations (participant1, participant2, context_type)
     values ('88888888-8888-4888-8888-888888888881',
             '99999999-9999-4999-8999-999999999991',
             'order') $$,
  '42501',
  null,
  'supplier cannot create a conversation without being a participant'
);

select * from finish();
rollback;
