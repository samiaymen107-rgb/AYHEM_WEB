import { createMemoryEventAdapter } from "./memory-event-adapter.js";

const EVENT_TYPE = "org.ayhem.memory.record.appended.v1";
const MAX_BATCH = 25;
const MAX_EVENT_BYTES = 100_000;

function validBaseUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw new TypeError("federation_supabase_url_invalid"); }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
    throw new TypeError("federation_https_url_required");
  }
  return url.origin;
}

/**
 * Explicit, foreground-only client for the AYHEM Supabase Federation Edge Function.
 * It consumes the durable local outbox and the canonical LINK event adapter.
 * It never schedules itself, migrates legacy storage, or uses a service-role key.
 */
export function createSupabaseFederationClient({
  supabaseUrl,
  anonKey,
  fetchImpl = globalThis.fetch,
  getAccessToken,
  consent,
  outbox,
  eventAdapter = createMemoryEventAdapter(),
  producer = "AYHEM_WEB",
  now = () => new Date().toISOString(),
} = {}) {
  const origin = validBaseUrl(supabaseUrl);
  const endpoint = origin + "/functions/v1/ayhem-federation";
  if (typeof anonKey !== "string" || !anonKey.trim()) throw new TypeError("federation_public_api_key_required");
  if (typeof fetchImpl !== "function") throw new TypeError("federation_fetch_required");
  if (typeof getAccessToken !== "function") throw new TypeError("federation_token_provider_required");
  if (typeof consent !== "function") throw new TypeError("federation_consent_provider_required");
  if (!outbox || ["pending", "markDelivered", "recordFailure"].some(name => typeof outbox[name] !== "function")) {
    throw new TypeError("federation_outbox_required");
  }
  if (!eventAdapter || typeof eventAdapter.toEvent !== "function") throw new TypeError("federation_event_adapter_required");

  async function request(action, body) {
    const token = await getAccessToken();
    if (typeof token !== "string" || !token.trim() || /\s/.test(token.trim())) {
      throw new Error("federation_access_token_unavailable");
    }
    let response;
    try {
      response = await fetchImpl(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "authorization": "Bearer " + token.trim(),
          "apikey": anonKey.trim(),
          "accept": "application/json",
        },
        body: JSON.stringify({ action, ...body }),
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
      });
    } catch {
      throw new Error("federation_network_error");
    }
    let result;
    try { result = await response.json(); } catch { throw new Error("federation_response_invalid_json"); }
    if (!response.ok) {
      const code = typeof result?.error === "string" ? result.error : "federation_http_error";
      const error = new Error(code);
      error.status = response.status;
      throw error;
    }
    return result;
  }

  async function pushPending({ limit = MAX_BATCH } = {}) {
    if (await consent() !== true) throw new Error("federation_consent_required");
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_BATCH) throw new RangeError("federation_batch_limit_invalid");
    const pending = await outbox.pending({ limit });
    if (!pending.length) return Object.freeze({ selected: 0, delivered: 0, pending: 0 });

    const events = [];
    for (const item of pending) {
      if (!item || item.status !== "pending" || item.recordId !== item.payload?.id ||
          item.eventId !== "memory-record:" + item.recordId) {
        throw new TypeError("federation_outbox_event_invalid");
      }
      const event = await eventAdapter.toEvent(item.payload, {
        sourceKind: item.payload.source?.kind ?? "user_input",
        traceId: "sync-" + item.eventId,
        eventId: item.eventId,
      });
      if (event.type !== EVENT_TYPE || event.source !== producer) throw new TypeError("federation_event_contract_invalid");
      if (new TextEncoder().encode(JSON.stringify(event)).byteLength > MAX_EVENT_BYTES) {
        throw new RangeError("federation_event_too_large");
      }
      events.push(event);
    }

    let result;
    try {
      if (await consent() !== true) throw new Error("federation_consent_required");
      result = await request("push", { federation_consent: true, events });
    } catch (error) {
      for (const item of pending) await outbox.recordFailure(item.eventId, error?.message || "federation_push_failed");
      throw error;
    }
    if (result?.protocolVersion !== "1" || !Array.isArray(result.acknowledgements)) {
      throw new Error("federation_acknowledgements_invalid");
    }
    const ids = new Set(pending.map(item => item.eventId));
    const acknowledgements = new Map();
    for (const ack of result.acknowledgements) {
      if (!ack || !ids.has(ack.eventId) || !["accepted", "duplicate"].includes(ack.status) ||
          acknowledgements.has(ack.eventId)) throw new Error("federation_acknowledgement_invalid");
      acknowledgements.set(ack.eventId, ack.status);
    }

    let delivered = 0;
    let stillPending = 0;
    for (const item of pending) {
      if (acknowledgements.has(item.eventId)) {
        await outbox.markDelivered(item.eventId);
        delivered++;
      } else {
        await outbox.recordFailure(item.eventId, "federation_acknowledgement_missing");
        stillPending++;
      }
    }
    return Object.freeze({ selected: pending.length, delivered, pending: stillPending });
  }

  async function pullEvents({ cursor = null, limit = 50 } = {}) {
    if (await consent() !== true) throw new Error("federation_consent_required");
    if (cursor !== null && (typeof cursor !== "string" || cursor.length > 512)) {
      throw new TypeError("federation_cursor_invalid");
    }
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new RangeError("federation_pull_limit_invalid");
    if (await consent() !== true) throw new Error("federation_consent_required");
    const result = await request("pull", { federation_consent: true, cursor, limit });
    if (result?.protocolVersion !== "1" || !Array.isArray(result.events) ||
        !(result.nextCursor === null || typeof result.nextCursor === "string") ||
        typeof result.hasMore !== "boolean") throw new Error("federation_pull_response_invalid");
    // Pull is intentionally read-only in this first client phase. The caller
    // must validate and append each record locally before persisting nextCursor.
    return Object.freeze({
      events: result.events,
      nextCursor: result.nextCursor,
      hasMore: result.hasMore,
    });
  }

  return Object.freeze({ pushPending, pullEvents });
}
