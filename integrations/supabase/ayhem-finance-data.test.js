const source = await Deno.readTextFile(new URL("./ayhem-finance-data.js", import.meta.url));

Deno.test("AYHEM Finance uses the authenticated AYHEM client only", () => {
  if (!source.includes("getAyhemSupabaseClient") || !source.includes("getAyhemSession")) {
    throw new Error("Authenticated client/session contract missing");
  }
  if (/service_role|STBNet|password|otp|cookie/i.test(source)) {
    throw new Error("Forbidden banking credential or service-role reference found");
  }
});

Deno.test("AYHEM Finance validates real calendar dates and transaction fields", () => {
  for (const token of ["isRealIsoDate", "INVALID_TRANSACTION_DATE", "INVALID_TRANSACTION_AMOUNT",
    "INVALID_TRANSACTION_TYPE", "INVALID_CURRENCY", "INVALID_TRANSACTION_SOURCE"]) {
    if (!source.includes(token)) throw new Error("Missing validation: " + token);
  }
});

Deno.test("AYHEM Finance import confirmation is atomic through a single RPC", () => {
  if (!source.includes('rpc("ayhem_confirm_finance_import"') ||
      !source.includes("IMPORT_COUNT_MISMATCH")) {
    throw new Error("Atomic import RPC contract missing");
  }
  if (/from\(TRANSACTIONS\)\.insert\(rows\)/.test(source) ||
      /from\(BATCHES\)\.update\(/.test(source)) {
    throw new Error("Non-atomic client-side batch finalization detected");
  }
});

Deno.test("AYHEM Finance never accepts caller-supplied owner_id", () => {
  if (/owner_id\s*:/.test(source)) throw new Error("Caller-controlled owner_id detected");
});
