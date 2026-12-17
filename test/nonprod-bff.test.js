import test from "node:test";
import assert from "node:assert/strict";
import { createAyhemNonprodBff } from "../api/nonprod-bff.js";
const linkToken = "synthetic-link-token-for-ayhem-web-test";
const clientToken = "synthetic-client-token-for-ayhem-web-test";
const traceId = "web-integration-trace-0001";
function response(status, payload) {
  return { status, ok: status >= 200 && status < 300, async json() { return payload; } };
}
function makeBff(fetchImpl) {
  return createAyhemNonprodBff({ linkUrl: "https://link.example.test", linkToken, clientToken, fetchImpl });
}
function request(method, url, headers = {}, body = "") {
  return {
    method, url, headers,
    async *[Symbol.asyncIterator]() { if (body) yield Buffer.from(body); }
  };
}
test("requires an authenticated non-production client token", async () => {
  let calls = 0;
  const handler = makeBff(async () => { calls++; return response(200, {}); });
  const req = request("POST", "/api/v1/cognition/assess-evidence", { "content-type": "application/json" }, JSON.stringify({ evidence: [] }));
  const res = { writeHead(status) { this.status = status; }, end(body) { this.body = body; } };
  await handler(req, res);
  assert.equal(res.status, 401);
  assert.equal(calls, 0);
});
test("routes a memory append through LINK with explicit tenant and subject scope", async () => {
  let captured;
  const handler = makeBff(async (url, options) => {
    captured = { url: String(url), options, payload: JSON.parse(options.body) };
    return response(200, { status: 201, data: { record_id: "synthetic-memory-001" }, traceId });
  });
  const req = request("POST", "/api/v1/memory/records", {
    authorization: `Bearer ${clientToken}`, "content-type": "application/json",
    "idempotency-key": "web-memory-write-001", "x-trace-id": traceId
  }, JSON.stringify({ record_type: "fact", source: { kind: "user_input", reference: "test" }, payload: { evidence: [{ id: "e1", statement: "synthetic" }] } }));
  const res = { writeHead(status) { this.status = status; }, end(body) { this.body = body; } };
  await handler(req, res);
  assert.equal(res.status, 201);
  assert.equal(captured.url, "https://link.example.test/api/v1/federation/request");
  assert.equal(captured.payload.serviceId, "AYHEM-MEMORY");
  assert.deepEqual(captured.payload.credentialContext, { serviceId: "AYHEM-WEB", tenantId: "tenant-test", subjectId: "subject-test" });
});
test("routes cognition requests without exposing a tenant token in transport metadata", async () => {
  let captured;
  const handler = makeBff(async (url, options) => {
    captured = { url: String(url), options, payload: JSON.parse(options.body) };
    return response(200, { status: 200, data: { assessment: { evidence_basis: "direct_or_cited" } }, traceId });
  });
  const req = request("POST", "/api/v1/cognition/assess-evidence", {
    authorization: `Bearer ${clientToken}`, "content-type": "application/json", "x-trace-id": traceId
  }, JSON.stringify({ evidence: [{ id: "e1", statement: "synthetic" }] }));
  const res = { writeHead(status) { this.status = status; }, end(body) { this.body = body; } };
  await handler(req, res);
  assert.equal(res.status, 200);
  assert.equal(captured.payload.serviceId, "AYHEM-COGNITION");
  assert.deepEqual(captured.payload.credentialContext, { serviceId: "AYHEM-WEB" });
  assert.equal(captured.options.headers.authorization, `Bearer ${linkToken}`);
});
