import test from "node:test";
import assert from "node:assert/strict";
import { createSupabaseFederationClient } from "../supabase-federation-client.js";

function makeOutbox() {
  const record = {
    id: "memory-record-0001", type: "fact",
    content: "A useful, validated AYHEM memory record.",
    status: "documented", createdAt: "2026-12-02T04:00:00.000Z",
    source: "chat:user-input", confidence: 1, supersedes: [], tags: ["learning-fuel"],
  };
  const events = new Map([[ "memory-record:" + record.id, {
    eventId: "memory-record:" + record.id, recordId: record.id, payload: record,
    status: "pending", attempts: 0, createdAt: record.createdAt,
  }]]);
  return {
    events,
    async pending({ limit }) { return [...events.values()].filter(x => x.status === "pending").slice(0, limit); },
    async markDelivered(id) { events.set(id, { ...events.get(id), status: "delivered" }); },
    async recordFailure(id, error) { const e=events.get(id); events.set(id,{...e,attempts:e.attempts+1,lastError:String(error)}); },
  };
}
const base = overrides => ({
  supabaseUrl: "https://example.supabase.co",
  anonKey: "public-anon-key",
  getAccessToken: async () => "short-lived-user-jwt",
  consent: async () => true,
  outbox: makeOutbox(),
  fetchImpl: async () => ({ ok: true, json: async () => ({ protocolVersion: "1", acknowledgements: [] }) }),
  ...overrides,
});

test("push sends LINK envelope to Supabase Edge Function and acknowledges idempotently", async () => {
  const outbox = makeOutbox();
  let request;
  const client = createSupabaseFederationClient(base({
    outbox,
    fetchImpl: async (url, init) => {
      request = { url, init };
      const body = JSON.parse(init.body);
      assert.equal(body.action, "push");
      assert.equal(body.federation_consent, true);
      assert.equal(body.events[0].type, "org.ayhem.memory.record.appended.v1");
      assert.equal(body.events[0].data.integrity.algorithm, "sha-256");
      return { ok: true, json: async () => ({
        protocolVersion: "1",
        acknowledgements: [{ eventId: body.events[0].id, status: "accepted" }],
      }) };
    },
  }));
  assert.deepEqual(await client.pushPending(), { selected: 1, delivered: 1, pending: 0 });
  assert.equal(request.url, "https://example.supabase.co/functions/v1/ayhem-federation");
  assert.equal(request.init.credentials, "omit");
  assert.equal(request.init.redirect, "error");
  assert.equal(request.init.headers.apikey, "public-anon-key");
  assert.equal(request.init.headers.authorization, "Bearer short-lived-user-jwt");
  assert.equal([...outbox.events.values()][0].status, "delivered");
});

test("no consent means no token request and no network call", async () => {
  let tokenCalls=0, fetchCalls=0;
  const client = createSupabaseFederationClient(base({
    consent: async () => false,
    getAccessToken: async () => { tokenCalls++; return "jwt"; },
    fetchImpl: async () => { fetchCalls++; return { ok: true }; },
  }));
  await assert.rejects(client.pushPending(), /federation_consent_required/);
  assert.equal(tokenCalls,0);
  assert.equal(fetchCalls,0);
});

test("failed requests retain pending events and record a safe error code", async () => {
  const outbox=makeOutbox();
  const client=createSupabaseFederationClient(base({
    outbox,
    fetchImpl: async () => { throw new Error("sensitive raw details"); },
  }));
  await assert.rejects(client.pushPending(), /federation_network_error/);
  const event=[...outbox.events.values()][0];
  assert.equal(event.status,"pending");
  assert.equal(event.attempts,1);
  assert.equal(event.lastError,"federation_network_error");
});

test("pull returns remote events without silently importing them", async () => {
  const remoteEvent={ id:"remote-event-0001", type:"org.ayhem.memory.record.appended.v1" };
  const client=createSupabaseFederationClient(base({
    fetchImpl: async (_url, init) => {
      assert.equal(JSON.parse(init.body).action,"pull");
      assert.equal(JSON.parse(init.body).federation_consent,true);
      return { ok:true, json:async()=>({protocolVersion:"1",events:[remoteEvent],nextCursor:"opaque-cursor",hasMore:false}) };
    },
  }));
  const result=await client.pullEvents({limit:20});
  assert.deepEqual(result,{events:[remoteEvent],nextCursor:"opaque-cursor",hasMore:false});
});

test("rejects insecure endpoints and invalid acknowledgement IDs", async () => {
  assert.throws(()=>createSupabaseFederationClient(base({supabaseUrl:"http://example.supabase.co"})),/federation_https_url_required/);
  const outbox=makeOutbox();
  const client=createSupabaseFederationClient(base({
    outbox,
    fetchImpl:async()=>({ok:true,json:async()=>({protocolVersion:"1",acknowledgements:[{eventId:"foreign",status:"accepted"}]})}),
  }));
  await assert.rejects(client.pushPending(),/federation_acknowledgement_invalid/);
  assert.equal([...outbox.events.values()][0].status,"pending");
});
