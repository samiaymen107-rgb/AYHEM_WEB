import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const pagePath = resolve(here, "../site/index.html");
const page = await readFile(pagePath, "utf8");

test("official site is Arabic RTL and mobile responsive", () => {
  assert.match(page, /<html lang="ar" dir="rtl">/);
  assert.match(page, /يفهمك بلغتك/);
  assert.doesNotMatch(page, /يفهمك بالتونسي/);
  assert.ok(page.includes("AYHEM — Your Digital Mind."));
  assert.doesNotMatch(page, /عقلك الرقمي — مشروع تونسي/);
  assert.match(page, /name="viewport"/);
  assert.match(page, /@media\s*\(max-width:/);
});

test("official site links to the existing app and legal/support pages", async () => {
  for (const file of ["index.html", "privacy.html", "terms.html", "support.html"]) {
    const publishedPath = `app/${file}`;
    assert.ok(page.includes(`href="${publishedPath}"`), `missing link: ${publishedPath}`);
    await readFile(resolve(dirname(pagePath), "..", file), "utf8");
  }
});

test("commercial claims clearly state that Plus billing is not active", () => {
  assert.match(page, /لا توجد حالياً عملية شراء أو اشتراك مدفوع/);
  assert.match(page, /الشراء والاشتراكات غير مفعّلة حالياً/);
  assert.match(page, /قيد الإعداد/);
});

test("site does not expose an unverified APK download or payment integration", () => {
  assert.doesNotMatch(page, /href=["'][^"']+\.apk(?:[?#][^"']*)?["']/i);
  assert.doesNotMatch(page, /stripe|paypal|checkout\.js|paymentintent/i);
  assert.doesNotMatch(page, /service_role|sk_live_|sb_secret_/i);
});

test("site has no external runtime dependencies", () => {
  assert.doesNotMatch(page, /<script[^>]+src=["']https?:/i);
  assert.doesNotMatch(page, /<link[^>]+href=["']https?:/i);
});


test("Pages deployment publishes the landing page at root and preserves the app under /app", async () => {
  const workflow = await readFile(resolve(here, "../.github/workflows/ayhem-pages-deploy.yml"), "utf8");
  assert.match(workflow, /upload-pages-artifact/);
  assert.match(workflow, /deploy-pages/);
  assert.match(workflow, /cp site\/index\.html _site\/index\.html/);
  assert.match(workflow, /_site\/app/);
});
