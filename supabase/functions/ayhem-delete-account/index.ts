import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
};

const OWNER_TABLES = [
  "ayhem_messages",
  "ayhem_memories",
  "ayhem_memory_history",
  "ayhem_decisions",
  "ayhem_documents",
  "ayhem_import_batches",
  "ayhem_sync_jobs",
  "ayhem_sync_sources",
  "ayhem_export_jobs",
  "ayhem_conversations",
  "ayhem_projects",
] as const;

function json(body: unknown, status = 200, requestId?: string) {
  const payload = requestId && body && typeof body === "object"
    ? Object.assign({}, body, { request_id: requestId })
    : body;
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

type DeletionDependencies = {
  env?: (name: string) => string | undefined;
  createClient?: typeof createClient;
};

type StorageBucket = {
  list: (path: string, options: {
    limit: number;
    offset: number;
    sortBy: { column: string; order: "asc" };
  }) => Promise<{
    data: Array<{ name: string; id: string | null }> | null;
    error: unknown | null;
  }>;
  remove: (paths: string[]) => Promise<{ error: unknown | null }>;
};

async function removeFolderContents(
  storage: StorageBucket,
  prefix: string,
): Promise<void> {
  const pageSize = 100;
  let offset = 0;
  const files: string[] = [];
  while (true) {
    const { data, error } = await storage.list(prefix, {
      limit: pageSize,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
    if (error) throw new Error("storage_list_failed");

    const entries = data ?? [];
    for (const entry of entries) {
      if (!entry?.name || entry.name === "." || entry.name === "..") continue;
      const path = prefix ? prefix + "/" + entry.name : entry.name;
      if (entry.id === null) {
        await removeFolderContents(storage, path);
      } else {
        files.push(path);
      }
    }
    if (entries.length < pageSize) break;
    offset += pageSize;
  }
  for (let i = 0; i < files.length; i += 100) {
    const { error: removeError } = await storage.remove(files.slice(i, i + 100));
    if (removeError) throw new Error("storage_remove_failed");
  }
}

export async function handler(req: Request, dependencies: DeletionDependencies = {}) {
  const requestId = crypto.randomUUID();
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405, requestId);

  const authorization = req.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) {
    return json({ error: "authentication_required" }, 401, requestId);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "invalid_json" }, 400, requestId);
  }
  if (body.confirmation !== "DELETE MY AYHEM ACCOUNT") {
    return json({ error: "explicit_confirmation_required" }, 400, requestId);
  }

  const readEnv = dependencies.env ?? ((name: string) => Deno.env.get(name));
  const makeClient = dependencies.createClient ?? createClient;
  const url = readEnv("SUPABASE_URL")?.replace(/\/+$/, "");
  const anonKey = readEnv("SUPABASE_ANON_KEY") || readEnv("SUPABASE_PUBLISHABLE_KEY");
  const serviceRoleKey = readEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceRoleKey) {
    return json({ error: "deletion_service_not_configured" }, 503, requestId);
  }

  const token = authorization.slice("Bearer ".length).trim();
  if (!token) return json({ error: "authentication_required" }, 401, requestId);

  const authClient = makeClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  const userId = authData?.user?.id;
  if (authError || !userId) return json({ error: "invalid_session" }, 401, requestId);

  const admin = makeClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Idempotent, owner-scoped cleanup. The Auth user is removed last so a
  // partially completed request can be safely retried by the still-authenticated owner.
  for (const table of OWNER_TABLES) {
    const { error } = await admin.from(table).delete().eq("owner_id", userId);
    if (error) {
      return json({ error: "account_data_deletion_incomplete", stage: "database", retryable: true }, 500, requestId);
    }
  }
  const { error: quotaError } = await admin
    .from("ayhem_rate_limit_windows")
    .delete()
    .eq("user_id", userId);
  if (quotaError) {
    return json({ error: "account_data_deletion_incomplete", stage: "database", retryable: true }, 500, requestId);
  }

  const bucket = admin.storage.from("ayhem-private-library");
  try {
    await removeFolderContents(bucket, userId);
  } catch {
    return json({ error: "account_data_deletion_incomplete", stage: "storage", retryable: true }, 500, requestId);
  }

  const { error: deleteUserError } = await admin.auth.admin.deleteUser(userId);
  if (deleteUserError) {
    return json({ error: "account_data_deletion_incomplete", stage: "authentication", retryable: true }, 500, requestId);
  }

  return json({
    ok: true,
    account_deleted: true,
    user_data_cleanup: "completed",
    message: "تم حذف الحساب وسجلات AYHEM وملفات المكتبة الخاصة المرتبطة به.",
  }, 200, requestId);
}

if (import.meta.main) Deno.serve(handler);
