import fs from "node:fs";
import assert from "node:assert/strict";

const schema = JSON.parse(fs.readFileSync(
  new URL("../schemas/universal-language-detection.v1.schema.json", import.meta.url),
  "utf8"
));

assert.equal(schema.type, "object");
assert.deepEqual(schema.required, ["language", "confidence", "needs_clarification"]);
assert.equal(schema.properties.confidence.minimum, 0);
assert.equal(schema.properties.confidence.maximum, 1);
assert.equal(schema.properties.needs_clarification.type, "boolean");
assert.equal(schema.properties.locale.pattern.includes("A-Za-z"), true);
assert.equal(schema.additionalProperties, false);

const validFixtures = [
  { language: "ar", locale: "ar-TN", dialect: "tunisian-arabic", confidence: 0.97, method: "model", needs_clarification: false },
  { language: "en", locale: "en-GB", dialect: "british-english", confidence: 0.91, method: "hybrid", needs_clarification: false },
  { language: null, confidence: 0.22, method: "model", needs_clarification: true, alternatives: [{ language: "fr", confidence: 0.4 }, { language: "en", confidence: 0.3 }] }
];

for (const item of validFixtures) {
  assert.ok(item.confidence >= 0 && item.confidence <= 1);
  assert.equal(typeof item.needs_clarification, "boolean");
  if (item.language !== null) assert.match(item.language, /^[a-z]{2,3}$/);
}
assert.equal(validFixtures[1].locale, "en-GB");
console.log("PASS: universal language contract structure and fixtures");
