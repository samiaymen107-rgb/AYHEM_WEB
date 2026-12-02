import { getAyhemSupabaseClient, getAyhemSession } from "./ayhem-supabase-auth.js";

const TRANSACTIONS = "ayhem_finance_transactions";
const BATCHES = "ayhem_finance_import_batches";
const TYPES = new Set(["income", "expense"]);
const SOURCES = new Set(["manual", "csv", "xlsx", "ocr", "bank_api"]);

function validateTransaction(input) {
  if (!input || typeof input !== "object") throw new TypeError("INVALID_TRANSACTION");
  const date = String(input.transaction_date || "");
  const description = String(input.description || "").trim();
  const type = String(input.transaction_type || "");
  const category = String(input.category || "other").trim();
  const amount = Number(input.amount);
  const currency = String(input.currency || "TND").toUpperCase();
  const source = String(input.source_type || "manual");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) throw new Error("INVALID_TRANSACTION_DATE");
  if (!description || description.length > 500) throw new Error("INVALID_TRANSACTION_DESCRIPTION");
  if (!TYPES.has(type)) throw new Error("INVALID_TRANSACTION_TYPE");
  if (!category || category.length > 80) throw new Error("INVALID_TRANSACTION_CATEGORY");
  if (!Number.isFinite(amount) || amount <= 0 || amount > 99999999999.999) throw new Error("INVALID_TRANSACTION_AMOUNT");
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error("INVALID_CURRENCY");
  if (!SOURCES.has(source)) throw new Error("INVALID_TRANSACTION_SOURCE");
  if (input.dedupe_key != null && !/^[a-f0-9]{64}$/.test(String(input.dedupe_key))) throw new Error("INVALID_DEDUPE_KEY");
  return {
    transaction_date: date,
    description,
    transaction_type: type,
    category,
    amount: Number(amount.toFixed(3)),
    currency,
    account_label: input.account_label ? String(input.account_label).trim().slice(0, 80) : null,
    source_type: source,
    external_reference: input.external_reference ? String(input.external_reference).slice(0, 160) : null,
    dedupe_key: input.dedupe_key || null,
    notes: input.notes ? String(input.notes).slice(0, 1000) : null,
    import_batch_id: input.import_batch_id || null,
  };
}

async function requireUser() {
  const session = await getAyhemSession();
  if (!session?.user?.id) throw new Error("AYHEM_AUTH_REQUIRED");
  return session.user.id;
}

export async function listAyhemFinanceTransactions({ from, to, limit = 500 } = {}) {
  await requireUser();
  const safeLimit = Math.min(1000, Math.max(1, Number.parseInt(limit, 10) || 500));
  let query = getAyhemSupabaseClient().from(TRANSACTIONS)
    .select("id,transaction_date,description,transaction_type,category,amount,currency,account_label,source_type,created_at")
    .order("transaction_date", { ascending: false }).limit(safeLimit);
  if (from) query = query.gte("transaction_date", from);
  if (to) query = query.lte("transaction_date", to);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function createAyhemFinanceTransaction(input) {
  await requireUser();
  const row = validateTransaction(input);
  const { data, error } = await getAyhemSupabaseClient()
    .from(TRANSACTIONS).insert(row)
    .select("id,transaction_date,description,transaction_type,category,amount,currency,account_label,source_type,created_at")
    .single();
  if (error) throw error;
  return data;
}

export async function createAyhemFinanceImportBatch({ sourceType, sourceName, totalItems }) {
  await requireUser();
  if (!["csv", "xlsx", "ocr", "manual"].includes(sourceType)) throw new Error("INVALID_IMPORT_SOURCE");
  const total = Number(totalItems);
  if (!Number.isInteger(total) || total < 0 || total > 10000) throw new Error("INVALID_IMPORT_COUNT");
  const { data, error } = await getAyhemSupabaseClient().from(BATCHES)
    .insert({ source_type: sourceType, source_name: sourceName ? String(sourceName).slice(0, 200) : null, total_items: total })
    .select("id,status,total_items,created_at").single();
  if (error) throw error;
  return data;
}

// Call only after the user has reviewed and explicitly confirmed the import preview.
export async function confirmAyhemFinanceImport(batchId, transactions) {
  await requireUser();
  if (!/^[0-9a-f-]{36}$/i.test(String(batchId || ""))) throw new Error("INVALID_IMPORT_BATCH_ID");
  if (!Array.isArray(transactions) || transactions.length < 1 || transactions.length > 1000) throw new Error("INVALID_IMPORT_ROWS");
  const rows = transactions.map(row => ({ ...validateTransaction(row), import_batch_id: batchId }));
  const client = getAyhemSupabaseClient();
  const { data: batch, error: batchError } = await client.from(BATCHES)
    .select("id,status,total_items").eq("id", batchId).single();
  if (batchError) throw batchError;
  if (batch.status !== "pending" || batch.total_items !== rows.length) throw new Error("IMPORT_BATCH_NOT_PENDING_OR_COUNT_MISMATCH");
  const { data, error } = await client.from(TRANSACTIONS).insert(rows)
    .select("id,transaction_date,description,transaction_type,category,amount,currency");
  if (error) throw error;
  const { error: updateError } = await client.from(BATCHES).update({
    status: "imported", imported_items: data.length, failed_items: 0, reviewed_at: new Date().toISOString()
  }).eq("id", batchId).eq("status", "pending");
  if (updateError) throw updateError;
  return data;
}

export async function deleteAyhemFinanceTransaction(id) {
  await requireUser();
  if (!/^[0-9a-f-]{36}$/i.test(String(id || ""))) throw new Error("INVALID_TRANSACTION_ID");
  const { error } = await getAyhemSupabaseClient().from(TRANSACTIONS).delete().eq("id", id);
  if (error) throw error;
}
