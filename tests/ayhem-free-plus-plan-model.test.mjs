import test from "node:test";
import assert from "node:assert/strict";
import { FEATURE_CATALOG, PLAN_CATALOG, getFeatureStatus } from "../prototypes/ayhem-free-plus/plan-model.mjs";

test("Free is the only currently available product tier", () => {
  assert.equal(PLAN_CATALOG.free.state, "available");
  assert.equal(PLAN_CATALOG.plus.state, "planned");
});

test("core chat and privacy controls remain available in both plans", () => {
  for (const id of ["core_chat", "existing_privacy_controls"]) {
    assert.equal(getFeatureStatus("free", id), "available");
    assert.equal(getFeatureStatus("plus", id), "available");
  }
});

test("all proposed Plus-only features remain planned, not active", () => {
  for (const feature of FEATURE_CATALOG.filter((item) => item.plus === "planned")) {
    assert.equal(getFeatureStatus("plus", feature.id), "planned");
  }
});

test("unknown plans and features fail closed", () => {
  assert.equal(getFeatureStatus("enterprise", "core_chat"), "unknown");
  assert.equal(getFeatureStatus("plus", "unlisted_feature"), "unknown");
});
