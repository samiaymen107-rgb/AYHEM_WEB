import { createMemoryRecord } from "./memory-schema.js";

const EVENT_TYPE = "org.ayhem.memory.record.appended.v1";
const SOURCE_KINDS = new Set(["user_input", "service", "import", "system"]);

function stable(value) {
  if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
  if (value && typeof value === "object") {
    return "{" + Object.keys(value).sort().map(key =>
      JSON.stringify(key) + ":" + stable(value[key])
    ).join(",") + "}";
  }
  return JSON.stringify(value);
}

async function sha256Hex(value) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle || typeof subtle.digest !== "function") throw new Error("federation_sha256_unavailable");
  const bytes = new TextEncoder().encode(stable(value));
  const digest = await subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

function requireText(value, code, max = 256) {
  if (typeof value !== "string" || !value.trim() || value.length > max) throw new TypeError(code);
  return value;
}

export async function decodeFederationEvent(event, { digest = sha256Hex } = {}) {
  if (!event || typeof event !== "object" || Array.isArray(event) ||
      event.specversion !== "1.0" || event.type !== EVENT_TYPE) {
    throw new TypeError("federation_event_invalid");
  }
  const data = event.data;
  if (!data || typeof data !== "object" || Array.isArray(data) ||
      data.schema_version !== "1.0.0" || data.record_id !== event.subject) {
    throw new TypeError("federation_event_data_invalid");
  }
  const recordId = requireText(data.record_id, "federation_record_id_invalid", 128);
  if (event.id !== "memory-record:" + recordId) throw new TypeError("federation_event_id_invalid");
  requireText(event.source, "federation_event_source_invalid", 100);
  requireText(event.traceid, "federation_event_trace_invalid", 128);

  const source = data.source;
  const payload = data.payload;
  const integrity = data.integrity;
  if (!source || typeof source !== "object" || !SOURCE_KINDS.has(source.kind) ||
      typeof source.reference !== "string" || !source.reference.trim() ||
      !payload || typeof payload !== "object" || Array.isArray(payload) ||
      !integrity || integrity.algorithm !== "sha-256" ||
      typeof integrity.digest !== "string" || !/^[a-f0-9]{64}$/.test(integrity.digest)) {
    throw new TypeError("federation_event_payload_invalid");
  }

  const unsignedData = { ...data };
  delete unsignedData.integrity;
  const calculated = await digest(unsignedData);
  if (calculated !== integrity.digest) throw new Error("federation_event_digest_mismatch");

  return createMemoryRecord({
    id: recordId,
    type: data.record_type,
    content: payload.content,
    status: payload.status,
    createdAt: data.created_at,
    source: source.reference,
    confidence: payload.confidence,
    supersedes: data.supersedes ?? [],
    tags: payload.tags ?? [],
  });
}

/**
 * Coordinates local durable memory with the authenticated federation client.
 * Imported remote events are appended without re-enqueueing them, preventing sync loops.
 */
export function createFederationSyncCoordinator({
  memoryStore,
  adapter,
  federationClient,
  getConsent,
  getUserId,
  storage = globalThis.localStorage,
  digest = sha256Hex,
} = {}) {
  if (!memoryStore || ["get", "list", "append"].some(name => typeof memoryStore[name] !== "function")) {
    throw new TypeError("federation_memory_store_required");
  }
  if (!adapter || typeof adapter.addRecord !== "function") throw new TypeError("federation_memory_adapter_required");
  if (!federationClient || ["pushPending", "pullEvents"].some(name => typeof federationClient[name] !== "function")) {
    throw new TypeError("federation_client_required");
  }
  if (typeof getConsent !== "function" || typeof getUserId !== "function") {
    throw new TypeError("federation_consent_and_user_providers_required");
  }

  function cursorKey(userId) {
    return "AYHEM_FEDERATION_CURSOR_V1:" + userId;
  }

  async function queueSavedMemory(saved) {
    const metadata = saved?.metadata;
    const id = metadata?.canonical_id;
    if (typeof id !== "string" || !id.trim() || typeof saved?.content !== "string" || !saved.content.trim()) {
      throw new TypeError("federation_saved_memory_invalid");
    }
    const createdAt = metadata.canonical_created_at || saved.created_at;
    const record = createMemoryRecord({
      id,
      type: "fact",
      content: saved.content,
      status: "documented",
      createdAt,
      source: typeof saved.source === "string" && saved.source.trim() ? saved.source : "ayhem-chat-memory",
      confidence: Number.isFinite(metadata.confidence) ? metadata.confidence : 1,
      supersedes: [],
      tags: Array.isArray(saved.tags) ? [...new Set(saved.tags.filter(tag => typeof tag === "string" && tag.trim()))] : [],
    });

    const existing = await memoryStore.get(record.id);
    if (existing) {
      if (stable(existing) !== stable(record)) throw new Error("federation_local_record_conflict");
      return Object.freeze({ queued: false, alreadyPresent: true, sync: "unchanged" });
    }

    await memoryStore.append(record);
    if (await getConsent() !== true) {
      return Object.freeze({ queued: true, alreadyPresent: false, sync: "waiting_for_consent" });
    }
    try {
      const result = await syncNow();
      return Object.freeze({
        queued: true,
        alreadyPresent: false,
        sync: result.pushed.pending > 0 ? "pending_retry" : "sent",
        result,
      });
    } catch {
      // The durable outbox retains the event; the cloud-memory write has already succeeded.
      return Object.freeze({ queued: true, alreadyPresent: false, sync: "pending_retry" });
    }
  }

  async function syncNow({ limit = 100 } = {}) {
    if (await getConsent() !== true) throw new Error("federation_consent_required");
    const userId = await getUserId();
    if (typeof userId !== "string" || !userId.trim()) throw new Error("authentication_required");
    if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") {
      throw new Error("federation_cursor_storage_unavailable");
    }

    const key = cursorKey(userId);
    const cursor = storage.getItem(key) || null;
    const pushed = await federationClient.pushPending();
    const pulled = await federationClient.pullEvents({ cursor, limit });
    if (!Array.isArray(pulled.events) || typeof pulled.hasMore !== "boolean" ||
        !(pulled.nextCursor === null || typeof pulled.nextCursor === "string")) {
      throw new Error("federation_pull_contract_invalid");
    }

    const incoming = [];
    for (const event of pulled.events) incoming.push(await decodeFederationEvent(event, { digest }));
    const existingRecords = await memoryStore.list();
    const existingById = new Map(existingRecords.map(record => [record.id, record]));
    const incomingById = new Map();
    for (const record of incoming) {
      if (incomingById.has(record.id)) {
        if (stable(incomingById.get(record.id)) !== stable(record)) {
          throw new Error("federation_batch_record_conflict");
        }
        continue;
      }
      incomingById.set(record.id, record);
    }

    let duplicates = incoming.length - incomingById.size;
    const toImport = [];
    for (const [id, record] of incomingById) {
      const existing = existingById.get(id);
      if (existing) {
        if (stable(existing) !== stable(record)) throw new Error("federation_local_record_conflict");
        duplicates++;
      } else {
        toImport.push(record);
      }
    }

    const combined = new Map(existingById);
    for (const [id, record] of incomingById) if (!combined.has(id)) combined.set(id, record);
    for (const record of incomingById.values()) {
      for (const targetId of record.supersedes) {
        const target = combined.get(targetId);
        if (!target || target.createdAt >= record.createdAt) {
          throw new Error("federation_lineage_validation_failed");
        }
      }
    }

    let imported = 0;
    for (const record of toImport) {
      try {
        await adapter.addRecord(record);
        imported++;
      } catch (error) {
        const raced = await memoryStore.get(record.id);
        if (!raced || stable(raced) !== stable(record)) throw error;
        duplicates++;
      }
    }

    // Advance only after every event has passed integrity, schema, and lineage checks.
    storage.setItem(key, pulled.nextCursor || "");
    return Object.freeze({
      pushed,
      pulled: pulled.events.length,
      imported,
      duplicates,
      hasMore: pulled.hasMore,
      nextCursor: pulled.nextCursor,
    });
  }

  return Object.freeze({
    queueSavedMemory,
    syncNow,
    listLocalRecords: () => memoryStore.list(),
  });
}
