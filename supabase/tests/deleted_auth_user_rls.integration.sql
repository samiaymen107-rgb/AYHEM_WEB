\set ON_ERROR_STOP on

-- CI-only disposable fixture for the deleted-identity restrictive RLS migration.
-- This test deliberately replays a previously issued JWT subject after deleting
-- the matching auth.users row. No production project is touched.

DO $$
DECLARE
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
    'ayhem_sync_sources'
  ];
BEGIN
  foreach table_name in array ayhem_tables loop
    execute format('create table public.%I (id bigint generated always as identity primary key, owner_id uuid not null)', table_name);
    execute format('alter table public.%I enable row level security', table_name);
    execute format(
      'create policy owner_access on public.%I for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))',
      table_name
    );
    execute format('grant select, insert, update, delete on public.%I to authenticated', table_name);
  end loop;
END
$$;

INSERT INTO auth.users (id) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');

DO $$
DECLARE
  table_name text;
  ayhem_tables text[] := array[
    'ayhem_conversations','ayhem_decisions','ayhem_documents','ayhem_export_jobs',
    'ayhem_import_batches','ayhem_memories','ayhem_memory_history','ayhem_messages',
    'ayhem_projects','ayhem_sync_jobs','ayhem_sync_sources'
  ];
BEGIN
  foreach table_name in array ayhem_tables loop
    execute format(
      'insert into public.%I (owner_id) values (%L), (%L)',
      table_name,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
    );
  end loop;
END
$$;

INSERT INTO storage.objects (bucket_id, name) VALUES
  ('ayhem-private-library', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/old-user.pdf'),
  ('ayhem-private-library', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/active-user.pdf');

\ir ../migrations/202611290001_ayhem_reject_deleted_auth_users.sql

-- Active account still sees its own data and files.
SET ROLE authenticated;
DO $$
DECLARE
  visible_count integer;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', true);
  SELECT count(*) INTO visible_count FROM public.ayhem_messages;
  IF visible_count <> 1 THEN RAISE EXCEPTION 'active user must still see exactly one own row'; END IF;
  SELECT count(*) INTO visible_count FROM storage.objects WHERE bucket_id = 'ayhem-private-library';
  IF visible_count <> 1 THEN RAISE EXCEPTION 'active user must still see exactly one own file'; END IF;
END
$$;
RESET ROLE;

-- Simulate account deletion while the old JWT remains available to the caller.
DELETE FROM auth.users WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

SET ROLE authenticated;
DO $$
DECLARE
  visible_count integer;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true);
  SELECT count(*) INTO visible_count FROM public.ayhem_messages;
  IF visible_count <> 0 THEN RAISE EXCEPTION 'deleted user JWT must see no AYHEM rows'; END IF;
  SELECT count(*) INTO visible_count FROM storage.objects WHERE bucket_id = 'ayhem-private-library';
  IF visible_count <> 0 THEN RAISE EXCEPTION 'deleted user JWT must see no private files'; END IF;

  BEGIN
    INSERT INTO public.ayhem_messages (owner_id) VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    RAISE EXCEPTION 'deleted user JWT unexpectedly inserted AYHEM data';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    INSERT INTO storage.objects (bucket_id, name)
    VALUES ('ayhem-private-library', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/after-delete.txt');
    RAISE EXCEPTION 'deleted user JWT unexpectedly uploaded a private file';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END
$$;
RESET ROLE;

SELECT 'AYHEM deleted-user JWT and private Storage denial checks passed' AS result;
