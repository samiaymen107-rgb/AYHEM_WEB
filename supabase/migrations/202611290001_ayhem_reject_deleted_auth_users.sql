-- AYHEM: reject already-deleted Auth identities even while an old JWT is unexpired.
-- Supabase documents that deleting auth.users does not immediately expire an issued JWT.
-- This restrictive policy layer makes the live Auth row a required condition for all AYHEM data access.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.ayhem_auth_user_exists()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users as auth_user
    where auth_user.id = (select auth.uid())
  );
$$;

revoke all on function private.ayhem_auth_user_exists() from public, anon;
grant execute on function private.ayhem_auth_user_exists() to authenticated;

do $$
declare
  table_name text;
  ayhem_tables text[] := array[
    'ayhem_conversations',
    'ayhem_decisions',
    'ayhem_documents',
    'ayhem_export_jobs',
    'ayhem_import_batches',
    'ayhem_memories',
    'ayhem_memory_history',
    'ayhem_messages',
    'ayhem_projects',
    'ayhem_sync_jobs',
    'ayhem_sync_sources',
    'ayhem_rate_limit_windows'
  ];
  policy_name text;
begin
  foreach table_name in array ayhem_tables loop
    policy_name := table_name || '_require_live_auth_user';
    if not exists (
      select 1
      from pg_policies
      where schemaname = 'public'
        and tablename = table_name
        and policyname = policy_name
    ) then
      execute format(
        'create policy %I on public.%I as restrictive for all to authenticated using (private.ayhem_auth_user_exists()) with check (private.ayhem_auth_user_exists())',
        policy_name,
        table_name
      );
    end if;
  end loop;
end
$$;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'ayhem_private_library_require_live_auth_user'
  ) then
    create policy ayhem_private_library_require_live_auth_user
      on storage.objects
      as restrictive
      for all
      to authenticated
      using (
        bucket_id <> 'ayhem-private-library'
        or private.ayhem_auth_user_exists()
      )
      with check (
        bucket_id <> 'ayhem-private-library'
        or private.ayhem_auth_user_exists()
      );
  end if;
end
$$;

comment on function private.ayhem_auth_user_exists() is
  'Restrictive AYHEM RLS guard: the JWT subject must still exist in auth.users; deleted users are denied even until JWT expiry.';
