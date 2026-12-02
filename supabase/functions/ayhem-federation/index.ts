import { createClient } from "npm:@supabase/supabase-js@2.57.0";

const PROJECT_URL = Deno.env.get("SUPABASE_URL") ?? "";
const PUBLIC_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";
// The deployed AYHEM web client uses this exact GitHub Pages origin.
// Additional trusted origins may be supplied as a comma-separated env var.
const ALLOWED_ORIGINS = new Set([
  "https://samiaymen107-rgb.github.io",
  "https://localhost", // Capacitor Android WebView origin for this app.
  ...(Deno.env.get("AYHEM_FEDERATION_ALLOWED_ORIGINS") ?? "")
    .split(",").map((value) => value.trim()).filter(Boolean),
]);
const EVENT_TYPE = "org.ayhem.memory.record.appended.v1";
const MAX_EVENTS = 25;
const MAX_EVENT_BYTES = 100_000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HEX_SHA256_RE = /^[a-f0-9]{64}$/;

function response(request: Request, body: unknown, status = 200) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  });
  const origin = request.headers.get("Origin");
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Headers", "authorization, apikey, content-type, x-client-info");
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    headers.set("Access-Control-Max-Age", "86400");
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return "{" + Object.keys(object).sort().map((key) =>
      JSON.stringify(key) + ":" + stable(object[key])
    ).join(",") + "}";
  }
  return JSON.stringify(value);
}

async function sha256(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(stable(value));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((part) => part.toString(16).padStart(2, "0")).join("");
}

function validText(value: unknown, max: number, min = 1): value is string {
  return typeof value === "string" && value.trim().length >= min && value.length <= max;
}

function validEvent(event: unknown): event is Record<string, unknown> {
  if (!event || typeof event !== "object" || Array.isArray(event)) return false;
  const value = event as Record<string, unknown>;
  const data = value.data as Record<string, unknown> | null;
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  const source = value.source;
  const trace = value.traceid;
  return value.specversion === "1.0" &&
    value.type === EVENT_TYPE &&
    validText(value.id, 128, 16) &&
    /^[A-Za-z0-9._:-]+$/.test(value.id as string) &&
    validText(source, 100) &&
    validText(trace, 128, 16) &&
    /^[A-Za-z0-9._:-]+$/.test(trace as string) &&
    validText(value.subject, 128) &&
    data.schema_version === "1.0.0" &&
    data.record_id === value.subject &&
    validText(data.record_type, 64) &&
    validText(data.created_at, 40) &&
    !!data.source && typeof data.source === "object" &&
    !!data.payload && typeof data.payload === "object";
}

function parseCursor(cursor: unknown): { createdAt: string; id: string } | null {
  if (cursor === undefined || cursor === null || cursor === "") return null;
  if (typeof cursor !== "string" || cursor.length > 512) throw new Error("cursor_invalid");
  let decoded: unknown;
  try {
    decoded = JSON.parse(atob(cursor.replace(/-/g, "+").replace(/_/g, "/")));
  } catch {
    throw new Error("cursor_invalid");
  }
  if (!decoded || typeof decoded !== "object") throw new Error("cursor_invalid");
  const value = decoded as Record<string, unknown>;
  const date = typeof value.createdAt === "string" ? new Date(value.createdAt) : null;
  if (!date || Number.isNaN(date.getTime()) || date.toISOString() !== value.createdAt ||
      typeof value.id !== "string" || !UUID_RE.test(value.id)) {
    throw new Error("cursor_invalid");
  }
  return { createdAt: value.createdAt as string, id: value.id };
}

function encodeCursor(row: { created_at: string; id: string }): string {
  return btoa(JSON.stringify({ createdAt: row.created_at, id: row.id }))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    const origin = request.headers.get("Origin");
    if (origin && !ALLOWED_ORIGINS.has(origin)) return response(request, { error: "origin_not_allowed" }, 403);
    return response(request, { ok: true });
  }
  if (request.method !== "POST") return response(request, { error: "method_not_allowed" }, 405);
  const origin = request.headers.get("Origin");
  if (origin && !ALLOWED_ORIGINS.has(origin)) return response(request, { error: "origin_not_allowed" }, 403);
  if (!PROJECT_URL || !PUBLIC_KEY) return response(request, { error: "federation_not_configured" }, 503);

  const authorization = request.headers.get("Authorization") ?? "";
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return response(request, { error: "authentication_required" }, 401);

  const supabase = createClient(PROJECT_URL, PUBLIC_KEY, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: authError } = await supabase.auth.getUser(token);
  const user = userData?.user;
  if (authError || !user) return response(request, { error: "invalid_session" }, 401);

  let input: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 300_000) {
      return response(request, { error: "request_too_large" }, 413);
    }
    input = JSON.parse(raw);
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("body_invalid");
  } catch {
    return response(request, { error: "body_invalid" }, 400);
  }

  if ((input.action === "push" || input.action === "pull") && input.federation_consent !== true) {
    return response(request, { error: "federation_consent_required" }, 403);
  }

  if (input.action === "push") {
    if (!Array.isArray(input.events) || input.events.length < 1 || input.events.length > MAX_EVENTS) {
      return response(request, { error: "events_batch_invalid", maxEvents: MAX_EVENTS }, 400);
    }
    const acknowledgements: Array<{ eventId: string; status: string }> = [];
    for (const event of input.events) {
      if (!validEvent(event)) return response(request, { error: "event_invalid" }, 400);
      const serialized = JSON.stringify(event);
      if (new TextEncoder().encode(serialized).byteLength > MAX_EVENT_BYTES) {
        return response(request, { error: "event_too_large" }, 413);
      }
      const data = event.data as Record<string, unknown>;
      const memoryRecord = { ...data };
      delete memoryRecord.integrity;
      const digest = await sha256(memoryRecord);
      const suppliedIntegrity = data.integrity as Record<string, unknown> | undefined;
      if (!suppliedIntegrity || suppliedIntegrity.algorithm !== "sha-256" ||
          suppliedIntegrity.digest !== digest || !HEX_SHA256_RE.test(digest)) {
        return response(request, { error: "event_digest_invalid", eventId: event.id }, 400);
      }

      const row = {
        owner_id: user.id,
        event_id: event.id as string,
        protocol_version: "1",
        event_type: EVENT_TYPE,
        source: event.source as string,
        trace_id: event.traceid as string,
        record_id: event.subject as string,
        payload: event,
        payload_digest: digest,
      };
      const { error: insertError } = await supabase.from("ayhem_federation_events").insert(row);
      if (!insertError) {
        acknowledgements.push({ eventId: row.event_id, status: "accepted" });
        continue;
      }
      if (insertError.code !== "23505") {
        return response(request, { error: "event_store_failed", code: insertError.code }, 503);
      }
      const { data: existing, error: readError } = await supabase
        .from("ayhem_federation_events")
        .select("payload_digest")
        .eq("owner_id", user.id)
        .eq("event_id", row.event_id)
        .maybeSingle();
      if (readError || !existing) return response(request, { error: "duplicate_check_failed" }, 503);
      if (existing.payload_digest !== digest) {
        return response(request, { error: "event_id_conflict", eventId: row.event_id }, 409);
      }
      acknowledgements.push({ eventId: row.event_id, status: "duplicate" });
    }
    return response(request, { protocolVersion: "1", acknowledgements });
  }

  if (input.action === "pull") {
    let cursor: { createdAt: string; id: string } | null;
    try {
      cursor = parseCursor(input.cursor);
    } catch {
      return response(request, { error: "cursor_invalid" }, 400);
    }
    const limit = Number.isInteger(input.limit) ? Number(input.limit) : 50;
    if (limit < 1 || limit > 100) return response(request, { error: "limit_invalid" }, 400);

    let query = supabase.from("ayhem_federation_events")
      .select("id,event_id,payload,payload_digest,created_at")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(limit);
    if (cursor) {
      query = query.or(
        "created_at.gt." + cursor.createdAt + ",and(created_at.eq." + cursor.createdAt + ",id.gt." + cursor.id + ")",
      );
    }
    const { data: rows, error } = await query;
    if (error) return response(request, { error: "event_pull_failed" }, 503);
    const events = rows ?? [];
    const last = events.length ? events[events.length - 1] : null;
    return response(request, {
      protocolVersion: "1",
      events: events.map((row) => row.payload),
      nextCursor: last ? encodeCursor(last) : (typeof input.cursor === "string" ? input.cursor : null),
      hasMore: events.length === limit,
    });
  }

  return response(request, { error: "action_invalid" }, 400);
});
