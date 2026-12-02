-- AYHEM Banking Intelligence: isolated personal-finance data.
-- Apply only after review and explicit approval; this file is not applied to production.
create table if not exists public.ayhem_finance_import_batches (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  source_type text not null check (source_type in ('csv','xlsx','ocr','manual')),
  source_name text,
  status text not null default 'pending' check (status in ('pending','reviewed','imported','failed')),
  total_items integer not null default 0 check (total_items >= 0),
  imported_items integer not null default 0 check (imported_items >= 0),
  failed_items integer not null default 0 check (failed_items >= 0),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  constraint ayhem_finance_import_counts_valid check (imported_items + failed_items <= total_items)
);

create table if not exists public.ayhem_finance_transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  import_batch_id uuid references public.ayhem_finance_import_batches(id) on delete set null,
  transaction_date date not null,
  description text not null check (char_length(description) between 1 and 500),
  transaction_type text not null check (transaction_type in ('income','expense')),
  category text not null default 'other' check (char_length(category) between 1 and 80),
  amount numeric(14,3) not null check (amount > 0),
  currency char(3) not null default 'TND' check (currency ~ '^[A-Z]{3}$'),
  account_label text check (account_label is null or char_length(account_label) <= 80),
  source_type text not null default 'manual' check (source_type in ('manual','csv','xlsx','ocr','bank_api')),
  external_reference text check (external_reference is null or char_length(external_reference) <= 160),
  dedupe_key text check (dedupe_key is null or dedupe_key ~ '^[a-f0-9]{64}$'),
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists ayhem_finance_transactions_owner_dedupe_uidx
  on public.ayhem_finance_transactions(owner_id, dedupe_key)
  where dedupe_key is not null;
create index if not exists ayhem_finance_transactions_owner_date_idx
  on public.ayhem_finance_transactions(owner_id, transaction_date desc);
create index if not exists ayhem_finance_transactions_owner_type_date_idx
  on public.ayhem_finance_transactions(owner_id, transaction_type, transaction_date desc);
create index if not exists ayhem_finance_import_batches_owner_created_idx
  on public.ayhem_finance_import_batches(owner_id, created_at desc);

alter table public.ayhem_finance_transactions enable row level security;
alter table public.ayhem_finance_import_batches enable row level security;

drop policy if exists ayhem_finance_transactions_select_own on public.ayhem_finance_transactions;
create policy ayhem_finance_transactions_select_own on public.ayhem_finance_transactions
  for select to authenticated using ((select auth.uid()) = owner_id);
drop policy if exists ayhem_finance_transactions_insert_own on public.ayhem_finance_transactions;
create policy ayhem_finance_transactions_insert_own on public.ayhem_finance_transactions
  for insert to authenticated with check ((select auth.uid()) = owner_id);
drop policy if exists ayhem_finance_transactions_update_own on public.ayhem_finance_transactions;
create policy ayhem_finance_transactions_update_own on public.ayhem_finance_transactions
  for update to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
drop policy if exists ayhem_finance_transactions_delete_own on public.ayhem_finance_transactions;
create policy ayhem_finance_transactions_delete_own on public.ayhem_finance_transactions
  for delete to authenticated using ((select auth.uid()) = owner_id);

drop policy if exists ayhem_finance_import_batches_select_own on public.ayhem_finance_import_batches;
create policy ayhem_finance_import_batches_select_own on public.ayhem_finance_import_batches
  for select to authenticated using ((select auth.uid()) = owner_id);
drop policy if exists ayhem_finance_import_batches_insert_own on public.ayhem_finance_import_batches;
create policy ayhem_finance_import_batches_insert_own on public.ayhem_finance_import_batches
  for insert to authenticated with check ((select auth.uid()) = owner_id);
drop policy if exists ayhem_finance_import_batches_update_own on public.ayhem_finance_import_batches;
create policy ayhem_finance_import_batches_update_own on public.ayhem_finance_import_batches
  for update to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
drop policy if exists ayhem_finance_import_batches_delete_own on public.ayhem_finance_import_batches;
create policy ayhem_finance_import_batches_delete_own on public.ayhem_finance_import_batches
  for delete to authenticated using ((select auth.uid()) = owner_id);

revoke all on public.ayhem_finance_transactions from anon;
revoke all on public.ayhem_finance_import_batches from anon;
grant select, insert, update, delete on public.ayhem_finance_transactions to authenticated;
grant select, insert, update, delete on public.ayhem_finance_import_batches to authenticated;

-- Atomic import: rows and batch state commit together or not at all.
create or replace function public.ayhem_confirm_finance_import(p_batch_id uuid, p_rows jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_batch public.ayhem_finance_import_batches%rowtype;
  v_count integer;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication required' using errcode = '28000';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) < 1
     or jsonb_array_length(p_rows) > 1000 then
    raise exception 'invalid import rows' using errcode = '22023';
  end if;

  select * into v_batch
  from public.ayhem_finance_import_batches
  where id = p_batch_id and owner_id = (select auth.uid())
  for update;

  if not found or v_batch.status <> 'pending'
     or v_batch.total_items <> jsonb_array_length(p_rows) then
    raise exception 'import batch is not pending or row count differs' using errcode = '22023';
  end if;

  insert into public.ayhem_finance_transactions
    (import_batch_id, transaction_date, description, transaction_type, category,
     amount, currency, account_label, source_type, external_reference, dedupe_key, notes)
  select p_batch_id, r.transaction_date, r.description, r.transaction_type,
         coalesce(nullif(r.category,''),'other'), r.amount,
         coalesce(nullif(r.currency,''),'TND'), r.account_label,
         coalesce(nullif(r.source_type,''),v_batch.source_type),
         r.external_reference, r.dedupe_key, r.notes
  from jsonb_to_recordset(p_rows) as r(
    transaction_date date, description text, transaction_type text, category text,
    amount numeric, currency text, account_label text, source_type text,
    external_reference text, dedupe_key text, notes text
  );

  get diagnostics v_count = row_count;
  update public.ayhem_finance_import_batches
  set status = 'imported', imported_items = v_count, failed_items = 0,
      reviewed_at = now()
  where id = p_batch_id and owner_id = (select auth.uid()) and status = 'pending';

  if not found then
    raise exception 'import batch state changed' using errcode = '40001';
  end if;
  return v_count;
end;
$$;

revoke all on function public.ayhem_confirm_finance_import(uuid,jsonb) from public, anon;
grant execute on function public.ayhem_confirm_finance_import(uuid,jsonb) to authenticated;

comment on table public.ayhem_finance_transactions is
  'User-owned financial records for AYHEM Banking Intelligence; not a bank feed. Never store credentials, card data, or full account numbers.';
comment on table public.ayhem_finance_import_batches is
  'User-owned import review batches; rows are saved only after explicit user confirmation.';
