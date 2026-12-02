\set ON_ERROR_STOP on

-- Disposable PostgreSQL integration test. Never run against production.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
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

SELECT 'AYHEM Finance RLS, owner-spoofing, and dedupe integration checks passed' AS result;
