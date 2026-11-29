const read = (path: string) => Deno.readTextFile(path);

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function includes(source: string, fragment: string, message: string) {
  assert(source.includes(fragment), message);
}

Deno.test("Account deletion: requires verified owner identity and explicit confirmation", async () => {
  const source = await read("supabase/functions/ayhem-delete-account/index.ts");
  includes(source, 'authorization.startsWith("Bearer ")', "Deletion must require a bearer token");
  includes(source, "auth.getUser(token)", "Deletion must validate the access token with Supabase Auth");
  includes(source, 'body.confirmation !== "DELETE MY AYHEM ACCOUNT"', "Deletion must require the exact confirmation phrase");
  assert(!source.includes("body.user_id"), "Deletion must never accept a caller-selected user ID");
  includes(source, "SUPABASE_SERVICE_ROLE_KEY", "Admin credentials must remain server-side");
  includes(source, 'deleteUser(userId)', "The verified account must be deleted last");
});

Deno.test("Account deletion: cleans only owner-scoped records and private storage", async () => {
  const source = await read("supabase/functions/ayhem-delete-account/index.ts");
  for (const table of [
    "ayhem_messages", "ayhem_memories", "ayhem_memory_history", "ayhem_decisions",
    "ayhem_documents", "ayhem_import_batches", "ayhem_sync_jobs", "ayhem_sync_sources",
    "ayhem_export_jobs", "ayhem_conversations", "ayhem_projects",
  ]) {
    includes(source, '"' + table + '"', "Deletion allowlist is missing " + table);
  }
  includes(source, '.eq("owner_id", userId)', "Application data deletion must be owner-scoped");
  includes(source, '.eq("user_id", userId)', "Rate-limit deletion must be owner-scoped");
  includes(source, 'storage.from("ayhem-private-library")', "Deletion must clean the private file bucket");
  includes(source, "removeFolderContents", "Nested private folders must be traversed");
  includes(source, "retryable: true", "Partial cleanup must be reported as retryable");
});

Deno.test("Account deletion: expired identity is blocked by restrictive table and Storage policies", async () => {
  const migration = await read("supabase/migrations/202611290001_ayhem_reject_deleted_auth_users.sql");
  includes(migration, "private.ayhem_auth_user_exists()", "Migration must provide a live-Auth-identity guard");
  includes(migration, "from auth.users", "Guard must check the canonical Auth user row");
  includes(migration, "as restrictive for all to authenticated", "All AYHEM tables must reject deleted identities");
  includes(migration, "storage.objects", "Private Storage access must be guarded too");
  includes(migration, "bucket_id <> 'ayhem-private-library'", "Storage guard must be scoped to the AYHEM private bucket");
  includes(migration, "grant execute on function private.ayhem_auth_user_exists() to authenticated", "RLS roles must be able to evaluate the guard");
  assert(!/grant\s+execute\s+on\s+function[^;]+\s+to\s+public/i.test(migration), "Guard must not be executable by PUBLIC");
});

Deno.test("Account deletion UI: requires exact phrase and server confirmation before local sign-out", async () => {
  const ui = await read("integrations/supabase/ayhem-account-deletion.js");
  includes(ui, 'phraseInput?.value !== REQUIRED_PHRASE', "UI must validate the explicit confirmation phrase");
  includes(ui, 'functions.invoke("ayhem-delete-account"', "UI must call the account deletion Edge Function");
  includes(ui, "data?.account_deleted !== true", "UI must verify server-side deletion success");
  includes(ui, 'signOut({ scope: "local" })', "UI must clear local credentials only after successful deletion");
});
