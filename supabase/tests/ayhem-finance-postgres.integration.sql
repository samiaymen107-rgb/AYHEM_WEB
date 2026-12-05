\set ON_ERROR_STOP on

-- Disposable PostgreSQL integration test. Never run against production.
-- PostgreSQL roles are cluster-wide, so earlier integration databases may have created them.
DO $
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
END $;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid()
RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
GRANT USAGE ON SCHEMA auth TO authenticated;
GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;

\ir ../migrations/202612020002_ayhem_finance_core.sql

INSERT INTO auth.users (id) VALUES
 ('11111111-1111-4111-8111-111111111111'),
 ('22222222-2222-4222-8222-222222222222');

DO $$
BEGIN
 IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.ayhem_finance_transactions'::regclass) THEN
   RAISE EXCEPTION 'finance transactions must have RLS enabled';
 END IF;
 IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.ayhem_finance_import_batches'::regclass) THEN
   RAISE EXCEPTION 'finance import batches must have RLS enabled';
 END IF;
 IF has_table_privilege('anon','public.ayhem_finance_transactions','SELECT') THEN
   RAISE EXCEPTION 'anon must not read finance transactions';
 END IF;
 IF has_function_privilege('anon','public.ayhem_confirm_finance_import(uuid,jsonb)','EXECUTE') THEN
   RAISE EXCEPTION 'anon must not execute finance import RPC';
 END IF;
 IF NOT has_function_privilege('authenticated','public.ayhem_confirm_finance_import(uuid,jsonb)','EXECUTE') THEN
   RAISE EXCEPTION 'authenticated users must execute finance import RPC';
 END IF;
END $$;

SET ROLE authenticated;
DO $$
DECLARE visible_count integer;
BEGIN
 PERFORM set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
 INSERT INTO public.ayhem_finance_transactions
   (transaction_date,description,transaction_type,category,amount)
 VALUES ('2026-12-01','Own test purchase','expense','test',12.500);
 SELECT count(*) INTO visible_count FROM public.ayhem_finance_transactions;
 IF visible_count <> 1 THEN RAISE EXCEPTION 'owner must see exactly one own transaction'; END IF;

 BEGIN
  INSERT INTO public.ayhem_finance_transactions
   (owner_id,transaction_date,description,transaction_type,category,amount)
  VALUES ('22222222-2222-4222-8222-222222222222','2026-12-01','Spoofed owner','expense','test',1);
  RAISE EXCEPTION 'cross-owner insert unexpectedly succeeded';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;

 INSERT INTO public.ayhem_finance_import_batches(source_type,total_items)
 VALUES ('csv',1);

 PERFORM set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
 SELECT count(*) INTO visible_count FROM public.ayhem_finance_transactions;
 IF visible_count <> 0 THEN RAISE EXCEPTION 'second user must not see first user transactions'; END IF;
 SELECT count(*) INTO visible_count FROM public.ayhem_finance_import_batches;
 IF visible_count <> 0 THEN RAISE EXCEPTION 'second user must not see first user import batches'; END IF;
 UPDATE public.ayhem_finance_transactions SET description='unauthorized update';
 GET DIAGNOSTICS visible_count = ROW_COUNT;
 IF visible_count <> 0 THEN RAISE EXCEPTION 'second user updated another user transaction'; END IF;
 DELETE FROM public.ayhem_finance_transactions;
 GET DIAGNOSTICS visible_count = ROW_COUNT;
 IF visible_count <> 0 THEN RAISE EXCEPTION 'second user deleted another user transaction'; END IF;
END $$;
RESET ROLE;

-- A repeated external dedupe key must be rejected for the same owner.
SET ROLE authenticated;
DO $$
BEGIN
 PERFORM set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
 INSERT INTO public.ayhem_finance_transactions
  (transaction_date,description,transaction_type,category,amount,dedupe_key)
 VALUES ('2026-12-01','Imported transfer','income','transfer',20,
 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
 BEGIN
  INSERT INTO public.ayhem_finance_transactions
   (transaction_date,description,transaction_type,category,amount,dedupe_key)
  VALUES ('2026-12-01','Imported transfer duplicate','income','transfer',20,
  'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
  RAISE EXCEPTION 'duplicate dedupe key unexpectedly accepted';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
END $$;
RESET ROLE;

-- Confirmed imports use one transaction: a valid import changes both rows and batch state.
SET ROLE authenticated;
DO $$
DECLARE
  batch_id uuid;
  imported_count integer;
  batch_status text;
BEGIN
  PERFORM set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
  INSERT INTO public.ayhem_finance_import_batches(source_type,total_items)
  VALUES ('csv',1) RETURNING id INTO batch_id;
  imported_count := public.ayhem_confirm_finance_import(batch_id,
    '[{"transaction_date":"2026-12-02","description":"Atomic import test","transaction_type":"expense","category":"test","amount":3.250,"currency":"TND","source_type":"csv"}]'::jsonb);
  IF imported_count <> 1 THEN RAISE EXCEPTION 'atomic import should insert exactly one row'; END IF;
  SELECT status INTO batch_status FROM public.ayhem_finance_import_batches WHERE id=batch_id;
  IF batch_status <> 'imported' THEN RAISE EXCEPTION 'batch must be marked imported in the same transaction'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.ayhem_finance_transactions WHERE import_batch_id=batch_id) THEN
    RAISE EXCEPTION 'atomic import transaction row missing';
  END IF;
END $$;
RESET ROLE;

SELECT 'AYHEM Finance RLS, owner-spoofing, dedupe, and atomic-import integration checks passed' AS result;
