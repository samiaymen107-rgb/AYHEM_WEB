import test from "node:test";
import assert from "node:assert/strict";
import { resolveAyhemPlan } from "../core/billing/entitlements.mjs";

const base = {
  user_id: "user-a",
  provider: "google_play",
  product_id: "ayhem_plus_monthly",
  verification_status: "verified",
  subscription_status: "active",
  purchase_state: "purchased",
  acknowledged: true,
  expires_at: "2027-01-01T00:00:00.000Z",
  refunded_at: null,
  revoked_at: null,
};
const options = {
  authenticatedUserId: "user-a",
  verifiedPurchase: base,
  allowedProductIds: ["ayhem_plus_monthly"],
  now: Date.parse("2026-12-02T00:00:00.000Z"),
};

test("a verified, acknowledged, active purchase for this user grants Plus", () => {
  assert.deepEqual(resolveAyhemPlan(options), {
    plan: "plus",
    reason: "verified_active_subscription",
  });
});

test("missing purchase fails closed to Free", () => {
  assert.equal(resolveAyhemPlan({ authenticatedUserId: "user-a" }).plan, "free");
});

test("cross-user purchase never grants Plus", () => {
  assert.equal(resolveAyhemPlan({ ...options, authenticatedUserId: "user-b" }).plan, "free");
});

test("unverified purchase never grants Plus", () => {
  assert.equal(resolveAyhemPlan({ ...options, verifiedPurchase: { ...base, verification_status: "pending" } }).plan, "free");
});

test("unknown product never grants Plus", () => {
  assert.equal(resolveAyhemPlan({ ...options, verifiedPurchase: { ...base, product_id: "unknown" } }).plan, "free");
});

test("expired, refunded, or revoked purchases never grant Plus", () => {
  for (const patch of [
    { expires_at: "2026-12-01T00:00:00.000Z" },
    { refunded_at: "2026-12-01T00:00:00.000Z" },
    { revoked_at: "2026-12-01T00:00:00.000Z" },
  ]) {
    assert.equal(resolveAyhemPlan({ ...options, verifiedPurchase: { ...base, ...patch } }).plan, "free");
  }
});

test("unacknowledged or pending purchases never grant Plus", () => {
  assert.equal(resolveAyhemPlan({ ...options, verifiedPurchase: { ...base, acknowledged: false } }).plan, "free");
  assert.equal(resolveAyhemPlan({ ...options, verifiedPurchase: { ...base, purchase_state: "pending" } }).plan, "free");
});

test("grace period remains entitled only until the verified expiry", () => {
  const grace = { ...base, subscription_status: "grace_period" };
  assert.equal(resolveAyhemPlan({ ...options, verifiedPurchase: grace }).plan, "plus");
  assert.equal(resolveAyhemPlan({ ...options, verifiedPurchase: grace, now: Date.parse("2027-01-02T00:00:00.000Z") }).plan, "free");
});

test("empty product allowlist and malformed input fail closed", () => {
  assert.equal(resolveAyhemPlan({ ...options, allowedProductIds: [] }).plan, "free");
  assert.equal(resolveAyhemPlan({ ...options, verifiedPurchase: "plus" }).plan, "free");
});
