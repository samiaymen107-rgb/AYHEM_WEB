import test from "node:test";
import assert from "node:assert/strict";
import { allowedOperation } from "../api/preview/ayhem-gateway.js";

test("allows only the fixed synthetic memory append payload", () => {
  const result = allowedOperation({
    operation: "memory.append",
    payload: {
      record_type: "fact.synthetic",
      source: { kind: "system", reference: "ayhem:web:vercel-preview-e2e-v1" },
      payload: { uncertainty: "synthetic-only" }
    }
  });
  assert.equal(result?.path, "/api/v1/memory/records");
  assert.equal(result?.method, "POST");
});

test("rejects arbitrary or user-authored memory payloads", () => {
  assert.equal(allowedOperation({ operation: "memory.append", payload: {
    record_type: "fact.user",
    source: { kind: "user", reference: "chat" },
    payload: { uncertainty: "synthetic-only" }
  }}), null);
  assert.equal(allowedOperation({ operation: "memory.append", payload: {
    record_type: "fact.synthetic",
    source: { kind: "system", reference: "other-source" },
    payload: { uncertainty: "synthetic-only" }
  }}), null);
});

test("allows a single bounded cognition assessment record id", () => {
  const result = allowedOperation({
    operation: "cognition.assess-memory",
    payload: { record_ids: ["synthetic-record-123"] }
  });
  assert.equal(result?.path, "/api/v1/cognition/assess-memory");
  assert.deepEqual(result?.body, { record_ids: ["synthetic-record-123"] });
});

test("rejects arbitrary routes and multiple record ids", () => {
  assert.equal(allowedOperation({ operation: "proxy", path: "/admin" }), null);
  assert.equal(allowedOperation({
    operation: "cognition.assess-memory",
    payload: { record_ids: ["one", "two"] }
  }), null);
});
