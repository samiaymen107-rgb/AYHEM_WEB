import { assertEquals } from "jsr:@std/assert@1.0.14";

Deno.test("federation migration is append-only and user scoped", async () => {
  const migration = await Deno.readTextFile(
    new URL("../migrations/202612020001_ayhem_federation_events.sql", import.meta.url),
  );
  assertEquals(migration.includes("enable row level security"), true);
  assertEquals(migration.includes("using ((select auth.uid()) = owner_id)"), true);
  assertEquals(migration.includes("with check ((select auth.uid()) = owner_id)"), true);
  assertEquals(migration.includes("unique (owner_id, event_id)"), true);
  assertEquals(/grant\\s+update|grant\\s+delete/i.test(migration), false);
});

Deno.test("federation function keeps user JWT verification enabled in deployment contract", async () => {
  const docs = await Deno.readTextFile(
    new URL("../../docs/architecture/AYHEM_FEDERATION_GATEWAY_V1.md", import.meta.url),
  );
  assertEquals(docs.includes("JWT verification enabled"), true);
  assertEquals(docs.includes("service-role key"), true);
  // The no-migration guarantee is intentional and must remain documented.
  assertEquals(docs.includes("No legacy IndexedDB migration is included"), true);
});
