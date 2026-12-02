import { assertEquals } from "jsr:@std/assert@1.0.14";

Deno.test("federation migration is append-only and user scoped", async () => {
  const migration = await Deno.readTextFile(
    new URL("../migrations/202612020001_ayhem_federation_events.sql", import.meta.url),
  );
  assertEquals(migration.includes("enable row level security"), true);
  assertEquals(migration.includes("using ((select auth.uid()) = owner_id)"), true);
  assertEquals(migration.includes("with check ((select auth.uid()) = owner_id)"), true);
  assertEquals(migration.includes("unique (owner_id, event_id)"), true);
  assertEquals(/grant\s+update|grant\s+delete/i.test(migration), false);
});

Deno.test("federation function keeps user JWT verification enabled in deployment contract", async () => {
  const docs = await Deno.readTextFile(
    new URL("../../docs/architecture/AYHEM_FEDERATION_GATEWAY_V1.md", import.meta.url),
  );
  assertEquals(docs.includes("JWT verification enabled"), true);
  assertEquals(docs.includes("service-role key"), true);
  assertEquals(docs.includes("No legacy IndexedDB migration is included"), true);
});

Deno.test("federation CORS is restricted to the verified AYHEM web origin plus explicit additions", async () => {
  const source = await Deno.readTextFile(
    new URL("../functions/ayhem-federation/index.ts", import.meta.url),
  );
  assertEquals(source.includes('"https://samiaymen107-rgb.github.io"'), true);
  assertEquals(source.includes('"https://localhost"'), true);
  assertEquals(source.includes("AYHEM_FEDERATION_ALLOWED_ORIGINS"), true);
  assertEquals(source.includes("Access-Control-Allow-Origin"), true);
});

Deno.test("Android Capacitor package and secure local origin match the AYHEM release contract", async () => {
  const config = JSON.parse(await Deno.readTextFile(
    new URL("../../capacitor.config.json", import.meta.url),
  ));
  assertEquals(config.appId, "com.ayhem.ai");
  assertEquals(config.server.hostname, "localhost");
  assertEquals(config.server.androidScheme, "https");
});


Deno.test("native AYHEM assistant uses private memory automatically without a memory toggle", async () => {
  const source = await Deno.readTextFile(
    new URL("../../native-android/app/src/main/java/tn/ayhem/ai/MainActivity.kt", import.meta.url),
  );
  assertEquals(source.includes("val allowMemorySharing = true"), true);
  assertEquals(source.includes("onMemorySharingChange"), false);
  assertEquals(source.includes("Checkbox(checked = allowMemorySharing"), false);
  assertEquals(source.includes("معطّل افتراضياً"), false);
});
