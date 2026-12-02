-- AYHEM Federation v1: authenticated append-only event transport.
-- This migration is committed for review; it is NOT applied to production by this PR.
-- Existing memory rows and local IndexedDB data are not modified or migrated.

create table if not exists public.ayhem_federation_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  event_id text not null,
  protocol_version text not null check (protocol_version = '1'),
  event_type text not null check (event_type = 'org.ayhem.memory.record.appended.v1'),
  source text not null check (char_length(source) between 1 and 100),
  trace_id text not null check (char_length(trace_id) between 16 and 128),
  record_id text not null check (char_length(record_id) between 1 and 128),
  payload jsonb not null,
  payload_digest text not null check (payload_digest ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  constraint ayhem_federation_events_owner_event_unique unique (owner_id, event_id)
);

create index if not exists ayhem_federation_events_owner_cursor_idx
  on public.ayhem_federation_events (owner_id, created_at, id);

alter table public.ayhem_federation_events enable row level security;

revoke all on table public.ayhem_federation_events from anon, public;
grant select, insert on table public.ayhem_federation_events to authenticated;

drop policy if exists "Users can read own federation events" on public.ayhem_federation_events;
create policy "Users can read own federation events"
  on public.ayhem_federation_events
  for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "Users can append own federation events" on public.ayhem_federation_events;
create policy "Users can append own federation events"
  on public.ayhem_federation_events
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

comment on table public.ayhem_federation_events is
  'AYHEM Federation v1 append-only user-scoped event log; updates and deletes are intentionally not granted.';
