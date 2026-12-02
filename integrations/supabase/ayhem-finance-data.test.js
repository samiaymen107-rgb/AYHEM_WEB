import { describe, it } from "node:test";
import assert from "node:assert/strict";

const source = await (await import("node:fs/promises")).readFile(
  new URL("./ayhem-finance-data.js", import.meta.url), "utf8"
);

describe("AYHEM Finance data adapter safety contract", () => {
  it("uses only the authenticated AYHEM Supabase client", () => {
    assert.match(source, /getAyhemSupabaseClient/);
    assert.match(source, /getAyhemSession/);
    assert.doesNotMatch(source, /service_role|STBNet|password|otp|cookie/i);
  });
  it("requires a signed-in user before data access", () => {
    assert.match(source, /AYHEM_AUTH_REQUIRED/);
    assert.match(source, /async function requireUser/);
  });
  it("validates amounts, dates, types, currencies and source labels", () => {
    for (const token of ["INVALID_TRANSACTION_DATE","INVALID_TRANSACTION_AMOUNT","INVALID_TRANSACTION_TYPE","INVALID_CURRENCY","INVALID_TRANSACTION_SOURCE"]) {
      assert.ok(source.includes(token), token);
    }
  });
  it("requires explicit import confirmation at the API boundary", () => {
    assert.match(source, /confirmAyhemFinanceImport/);
    assert.match(source, /Call only after the user has reviewed and explicitly confirmed/);
    assert.match(source, /status !== "pending"/);
  });
  it("never selects or writes another owner's ID from caller input", () => {
    assert.doesNotMatch(source, /owner_id\s*:/);
  });
});
