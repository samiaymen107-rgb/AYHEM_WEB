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
create policy ayhem_finance_transactions_select_own
  on public.ayhem_finance_transactions for select to authenticated
  using ((select auth.uid()) = owner_id);
drop policy if exists ayhem_finance_transactions_insert_own on public.ayhem_finance_transactions;
create policy ayhem_finance_transactions_insert_own
  on public.ayhem_finance_transactions for insert to authenticated
  with check ((select auth.uid()) = owner_id);
drop policy if exists ayhem_finance_transactions_update_own on public.ayhem_finance_transactions;
create policy ayhem_finance_transactions_update_own
  on public.ayhem_finance_transactions for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
drop policy if exists ayhem_finance_transactions_delete_own on public.ayhem_finance_transactions;
create policy ayhem_finance_transactions_delete_own
  on public.ayhem_finance_transactions for delete to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists ayhem_finance_import_batches_select_own on public.ayhem_finance_import_batches;
create policy ayhem_finance_import_batches_select_own
  on public.ayhem_finance_import_batches for select to authenticated
  using ((select auth.uid()) = owner_id);
drop policy if exists ayhem_finance_import_batches_insert_own on public.ayhem_finance_import_batches;
create policy ayhem_finance_import_batches_insert_own
  on public.ayhem_finance_import_batches for insert to authenticated
  with check ((select auth.uid()) = owner_id);
drop policy if exists ayhem_finance_import_batches_update_own on public.ayhem_finance_import_batches;
create policy ayhem_finance_import_batches_update_own
  on public.ayhem_finance_import_batches for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
drop policy if exists ayhem_finance_import_batches_delete_own on public.ayhem_finance_import_batches;
create policy ayhem_finance_import_batches_delete_own
  on public.ayhem_finance_import_batches for delete to authenticated
  using ((select auth.uid()) = owner_id);

revoke all on public.ayhem_finance_transactions from anon;
revoke all on public.ayhem_finance_import_batches from anon;
grant select, insert, update, delete on public.ayhem_finance_transactions to authenticated;
grant select, insert, update, delete on public.ayhem_finance_import_batches to authenticated;

comment on table public.ayhem_finance_transactions is
  'User-owned financial records for AYHEM Banking Intelligence; not a bank feed. Never store credentials, card data, or full account numbers.';
comment on table public.ayhem_finance_import_batches is
  'User-owned import review batches; rows are saved only after explicit user confirmation.';
