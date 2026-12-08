begin;

select plan(4);

select ok(
  exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'missions'
      and column_name = 'details'
  ),
  'missions expose structured brief details'
);

select ok(
  exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'mission_proposals'
      and column_name = 'details'
  ),
  'mission proposals expose structured response details'
);

select ok(
  exists (
    select 1
    from pg_indexes
    where schemaname = 'public'
      and indexname = 'idx_mission_proposals_details'
  ),
  'proposal details are indexed for review'
);

select ok(
  (select column_default
   from information_schema.columns
   where table_schema = 'public'
     and table_name = 'mission_proposals'
     and column_name = 'details') like '%{}%',
  'proposal details default to an empty object'
);

select * from finish();
rollback;
