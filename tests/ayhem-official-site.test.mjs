import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const siteDir = resolve(here, "../site");
const page = await readFile(resolve(siteDir, "index.html"), "utf8");
const english = await readFile(resolve(siteDir, "en/index.html"), "utf8");
const french = await readFile(resolve(siteDir, "fr/index.html"), "utf8");

test("official site keeps the Arabic RTL home page and is mobile responsive", () => {
  assert.match(page, /<html lang="ar" dir="rtl">/);
  assert.match(page, /يفهمك بلغتك/);
  assert.doesNotMatch(page, /يفهمك بالتونسي/);
  assert.match(page, /name="viewport"/);
  assert.match(page, /@media\s*\(max-width:/);
});

test("English and French pages declare the correct language and direction", () => {
  assert.match(english, /<html lang="en" dir="ltr">/);
  assert.match(french, /<html lang="fr" dir="ltr">/);
  assert.match(english, /Your Digital Mind/);
  assert.match(french, /Votre esprit numérique/);
  for (const localized of [english, french]) {
    assert.match(localized, /\.\.\/app\/index\.html/);
    assert.match(localized, /\.\.\/app\/privacy\.html/);
    assert.match(localized, /\.\.\/app\/terms\.html/);
    assert.match(localized, /\.\.\/app\/support\.html/);
  }
});

test("all language versions link to each other", () => {
  assert.match(page, /href="en\/">/);
  assert.match(page, /href="fr\/">/);
  assert.match(english, /href="\.\.\/">العربية/);
  assert.match(english, /href="\.\.\/fr\/">Français/);
  assert.match(french, /href="\.\.\/">العربية/);
  assert.match(french, /href="\.\.\/en\/">English/);
});

test("commercial wording confirms the initial free phase and no active payments", () => {
  assert.match(page, /لا توجد حالياً عملية شراء أو اشتراك مدفوع/);
  assert.match(page, /الشراء والاشتراكات غير مفعّلة حالياً/);
  assert.match(english, /No purchase or paid subscription is required/);
  assert.match(english, /Purchases and subscriptions are not enabled/);
  assert.match(french, /Aucun achat ni abonnement payant n’est requis/);
  assert.match(french, /Les achats et abonnements ne sont pas activés/);
});

test("site does not expose an unverified APK download, payment integration or secrets", () => {
  for (const localized of [page, english, french]) {
    assert.doesNotMatch(localized, /href=["'][^"']+\.apk(?:[?#][^"']*)?["']/i);
    assert.doesNotMatch(localized, /stripe|paypal|checkout\.js|paymentintent/i);
    assert.doesNotMatch(localized, /service_role|sk_live_|sb_secret_/i);
    assert.doesNotMatch(localized, /<script[^>]+src=["']https?:/i);
    assert.doesNotMatch(localized, /<link[^>]+href=["']https?:/i);
  }
});

test("Arabic landing page links to the existing app and legal/support pages", async () => {
  for (const file of ["index.html", "privacy.html", "terms.html", "support.html"]) {
    assert.ok(page.includes(`href="app/${file}"`), `missing link: app/${file}`);
    await readFile(resolve(siteDir, "..", file), "utf8");
  }
});

test("Pages deployment publishes all language routes and preserves the app under /app", async () => {
  const workflow = await readFile(resolve(here, "../.github/workflows/ayhem-pages-deploy.yml"), "utf8");
  assert.match(workflow, /upload-pages-artifact/);
  assert.match(workflow, /deploy-pages/);
  assert.match(workflow, /cp site\/index\.html _site\/index\.html/);
  assert.match(workflow, /cp site\/en\/index\.html _site\/en\/index\.html/);
  assert.match(workflow, /cp site\/fr\/index\.html _site\/fr\/index\.html/);
  assert.match(workflow, /_site\/app/);
});
