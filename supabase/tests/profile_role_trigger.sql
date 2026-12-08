begin;

select plan(5);

select ok(
  to_regprocedure('private.handle_new_user()') is not null,
  'profile creation function exists'
);

select ok(
  exists (
    select 1 from pg_trigger
    where tgname = 'on_auth_user_created'
      and tgrelid = 'auth.users'::regclass
      and not tgisinternal
  ),
  'profile creation trigger exists'
);

select ok(
  pg_get_functiondef('private.handle_new_user()'::regprocedure) like '%raw_user_meta_data ->> ''role''%',
  'initial role is read from signup metadata'
);

select ok(
  pg_get_functiondef('private.handle_new_user()'::regprocedure) like '%''expert''::public.user_role%',
  'expert role is persisted as an application role'
);

select ok(
  pg_get_functiondef('private.handle_new_user()'::regprocedure) not like '%''admin''::public.user_role%',
  'admin cannot be self-selected at signup'
);

select * from finish();
rollback;
