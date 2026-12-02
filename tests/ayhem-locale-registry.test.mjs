import test from "node:test";
import assert from "node:assert/strict";
import { AVAILABLE_LOCALES, LOCALES, getTextDirection, normalizeLocale, resolveLocale } from "../site/i18n/locale-registry.mjs";

test("only reviewed landing-page locales are marked available", () => {
  assert.deepEqual([...AVAILABLE_LOCALES].sort(), ["ar", "en", "fr"]);
  assert.equal(LOCALES.ur.status, "planned");
  assert.equal(LOCALES.sw.status, "planned");
});

test("locale tags normalize regional and underscore forms", () => {
  assert.equal(normalizeLocale("fr-CA"), "fr");
  assert.equal(normalizeLocale("ar_TN"), "ar");
  assert.equal(normalizeLocale("xx-YY"), null);
});

test("explicit supported preference takes precedence over browser languages", () => {
  assert.equal(resolveLocale({ preferred: "fr-CA", languages: ["ar-TN", "en-US"] }), "fr");
});

test("unsupported or planned preferences fall back to first available browser language", () => {
  assert.equal(resolveLocale({ preferred: "ur-PK", languages: ["sw", "ar-TN", "fr"] }), "ar");
  assert.equal(resolveLocale({ preferred: "es", languages: ["de", "en-GB"] }), "en");
});

test("RTL direction is defined for Arabic, Urdu, Persian and Hebrew", () => {
  for (const locale of ["ar", "ur", "fa", "he"]) assert.equal(getTextDirection(locale), "rtl");
  assert.equal(getTextDirection("en"), "ltr");
});
