-- AYHEM Social Core v1 — structural security smoke tests.
-- Run in a disposable test database or SQL editor after applying the migration.
do $$
declare
  expected text[] := array[
    'social_profiles','social_posts','social_follows',
    'social_comments','social_reactions','social_saved_posts'
  ];
  t text;
  rls boolean;
  policy_count integer;
begin
  foreach t in array expected loop
    select c.relrowsecurity into rls
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname=t and c.relkind='r';
    if coalesce(rls,false) is not true then
      raise exception 'RLS is not enabled for %', t;
    end if;
    select count(*) into policy_count
    from pg_policies where schemaname='public' and tablename=t;
    if policy_count=0 then
      raise exception 'No policies found for %', t;
    end if;
  end loop;
  if not exists (select 1 from pg_constraint where conname='social_follows_no_self') then
    raise exception 'Missing no-self-follow constraint';
  end if;
  if not exists (select 1 from pg_constraint where conname='social_posts_visibility') then
    raise exception 'Missing post visibility constraint';
  end if;
end $$;

select c.relname as table_name, c.relrowsecurity as rls_enabled,
       count(p.policyname) as policy_count
from pg_class c
join pg_namespace n on n.oid=c.relnamespace
left join pg_policies p on p.schemaname=n.nspname and p.tablename=c.relname
where n.nspname='public'
  and c.relname in ('social_profiles','social_posts','social_follows','social_comments','social_reactions','social_saved_posts')
group by c.relname,c.relrowsecurity
order by c.relname;
