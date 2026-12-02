import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createFederationSyncCoordinator } from "../federation-sync-coordinator.js";

function stable(value) {
  if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
  if (value && typeof value === "object") {
    return "{" + Object.keys(value).sort().map(key => JSON.stringify(key) + ":" + stable(value[key])).join(",") + "}";
  }
  return JSON.stringify(value);
}
function digest(value) { return createHash("sha256").update(stable(value)).digest("hex"); }

function makeStore(initial = []) {
  const records = new Map(initial.map(record => [record.id, record]));
  return {
    records,
    async get(id) { return records.get(id) || null; },
    async list() { return [...records.values()]; },
    async append(record) { if (records.has(record.id)) throw new Error("duplicate"); records.set(record.id, record); return record; },
    async addRecord(record) { if (records.has(record.id)) throw new Error("duplicate"); records.set(record.id, record); return record; },
  };
}
function makeEvent({ id = "remote-record-0001", content = "Remote memory fact", badDigest = false } = {}) {
  const data = {
    schema_version: "1.0.0",
    record_id: id,
    record_type: "fact",
    created_at: "2026-12-02T05:00:00.000Z",
    source: { kind: "user_input", reference: "ayhem-mobile" },
    payload: { content, status: "documented", confidence: 1, tags: ["federated"] },
  };
  const value = digest(data);
  data.integrity = { algorithm: "sha-256", digest: badDigest ? "0".repeat(64) : value };
  return {
    specversion: "1.0",
    id: "memory-record:" + id,
    type: "org.ayhem.memory.record.appended.v1",
    source: "AYHEM_MOBILE",
    time: "2026-12-02T05:00:01.000Z",
    subject: id,
    traceid: "sync-trace-000000001",
    data,
  };
}
function setup({ consent = true, existing = [], events = [makeEvent()] } = {}) {
  const store = makeStore(existing);
  const values = new Map();
  let pushCalls = 0, pullCalls = 0;
  const storage = {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, value); },
  };
  const coordinator = createFederationSyncCoordinator({
    memoryStore: store,
    adapter: store,
    federationClient: {
      async pushPending() { pushCalls++; return { selected: 0, delivered: 0, pending: 0 }; },
      async pullEvents() { pullCalls++; return { events, nextCursor: "next-cursor", hasMore: false }; },
    },
    getConsent: async () => consent,
    getUserId: async () => "user-1",
    storage,
  });
  return { coordinator, store, values, counts: () => ({ pushCalls, pullCalls }) };
}

test("queues only new cloud memories locally and waits for explicit consent", async () => {
  const env = setup({ consent: false, events: [] });
  const result = await env.coordinator.queueSavedMemory({
    content: "A new user fact to preserve",
    source: "ayhem-explicit-chat-save",
    tags: ["user-memory"],
    created_at: "2026-12-02T05:00:00.000Z",
    metadata: {
      canonical_id: "local-memory-0001",
      canonical_created_at: "2026-12-02T05:00:00.000Z",
      confidence: 1,
    },
  });
  assert.equal(result.queued, true);
  assert.equal(result.sync, "waiting_for_consent");
  assert.equal(env.store.records.size, 1);
  assert.deepEqual(env.counts(), { pushCalls: 0, pullCalls: 0 });
});

test("automatically pushes a new local memory only after this account opted in", async () => {
  const env = setup({ consent: true, events: [] });
  const result = await env.coordinator.queueSavedMemory({
    content: "A new user fact to preserve",
    source: "ayhem-explicit-chat-save",
    tags: ["user-memory"],
    created_at: "2026-12-02T05:00:00.000Z",
    metadata: {
      canonical_id: "local-memory-0002",
      canonical_created_at: "2026-12-02T05:00:00.000Z",
      confidence: 1,
    },
  });
  assert.equal(result.queued, true);
  assert.equal(result.sync, "sent");
  assert.deepEqual(env.counts(), { pushCalls: 1, pullCalls: 0 });
});

test("foreground sync imports a validated event and persists its cursor", async () => {
  const env = setup();
  const result = await env.coordinator.syncNow();
  assert.equal(result.imported, 1);
  assert.equal(result.duplicates, 0);
  assert.equal(env.store.records.get("remote-record-0001").source, "ayhem-mobile");
  assert.equal(env.values.get("AYHEM_FEDERATION_CURSOR_V1:user-1"), "next-cursor");
  assert.deepEqual(env.counts(), { pushCalls: 1, pullCalls: 1 });
});

test("rejects a bad integrity digest without importing or advancing the cursor", async () => {
  const env = setup({ events: [makeEvent({ badDigest: true })] });
  await assert.rejects(env.coordinator.syncNow(), /federation_event_digest_mismatch/);
  assert.equal(env.store.records.size, 0);
  assert.equal(env.values.has("AYHEM_FEDERATION_CURSOR_V1:user-1"), false);
});

test("does not overwrite a conflicting local record or advance the cursor", async () => {
  const existing = {
    id: "remote-record-0001", type: "fact", content: "Different local content",
    status: "documented", createdAt: "2026-12-02T05:00:00.000Z",
    source: "local", confidence: 1, supersedes: [], tags: ["federated"],
  };
  const env = setup({ existing: [existing] });
  await assert.rejects(env.coordinator.syncNow(), /federation_local_record_conflict/);
  assert.equal(env.store.records.get(existing.id).content, existing.content);
  assert.equal(env.values.has("AYHEM_FEDERATION_CURSOR_V1:user-1"), false);
});

test("refuses sync without explicit consent before any network call", async () => {
  const env = setup({ consent: false });
  await assert.rejects(env.coordinator.syncNow(), /federation_consent_required/);
  assert.deepEqual(env.counts(), { pushCalls: 0, pullCalls: 0 });
});
