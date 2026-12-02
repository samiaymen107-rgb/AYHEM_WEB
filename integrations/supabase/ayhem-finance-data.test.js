const source = await Deno.readTextFile(new URL("./ayhem-finance-data.js", import.meta.url));

Deno.test("AYHEM Finance uses the authenticated AYHEM client only", () => {
  if (!source.includes("getAyhemSupabaseClient") || !source.includes("getAyhemSession")) {
    throw new Error("Authenticated client/session contract missing");
  }
  if (/service_role|STBNet|password|otp|cookie/i.test(source)) {
    throw new Error("Forbidden banking credential or service-role reference found");
  }
});

Deno.test("AYHEM Finance validates transaction fields", () => {
  for (const token of ["INVALID_TRANSACTION_DATE","INVALID_TRANSACTION_AMOUNT","INVALID_TRANSACTION_TYPE","INVALID_CURRENCY","INVALID_TRANSACTION_SOURCE"]) {
    if (!source.includes(token)) throw new Error("Missing validation: " + token);
  }
});

Deno.test("AYHEM Finance requires a pending reviewed import batch before confirmation", () => {
  if (!source.includes("confirmAyhemFinanceImport") ||
      !source.includes("Call only after the user has reviewed and explicitly confirmed") ||
      !source.includes('batch.status !== "pending"')) {
    throw new Error("Import confirmation contract missing");
  }
});

Deno.test("AYHEM Finance never accepts caller-supplied owner_id", () => {
  if (/owner_id\s*:/.test(source)) throw new Error("Caller-controlled owner_id detected");
});
