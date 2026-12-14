import { cp, mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const output = path.join(root, "_site");
const appOutput = path.join(output, "app");

const excludedNames = new Set([
  ".git",
  ".github",
  ".vercel",
  ".supabase",
  "node_modules",
  "site",
  "_site",
]);

const excludedFiles = [
  /^\.env(?:\..*)?$/i,
  /^(?:credentials|secrets?)(?:\..*)?$/i,
  /^(?:id_rsa|id_ed25519)(?:\..*)?$/i,
  /\.(?:pem|key|p12|pfx|keystore|mobileprovision)$/i,
];

function shouldCopy(source) {
  const relative = path.relative(root, source);
  if (!relative || relative.startsWith("..")) return false;
  const parts = relative.split(path.sep);
  if (parts.some((part) => excludedNames.has(part))) return false;
  if (parts.some((part) => excludedFiles.some((pattern) => pattern.test(part)))) return false;
  return true;
}

await rm(output, { recursive: true, force: true });
await mkdir(appOutput, { recursive: true });

for (const entry of await readdir(root, { withFileTypes: true })) {
  const source = path.join(root, entry.name);
  if (!shouldCopy(source)) continue;
  await cp(source, path.join(appOutput, entry.name), {
    recursive: true,
    filter: shouldCopy,
  });
}

const requiredFiles = [
  "index.html",
  "privacy.html",
  "site/index.html",
  "site/en/index.html",
  "site/fr/index.html",
];

for (const file of requiredFiles) {
  const source = path.join(root, file);
  const info = await stat(source).catch(() => null);
  if (!info?.isFile()) {
    throw new Error(`Vercel static build failed: required file is missing: ${file}`);
  }
}

await mkdir(path.join(output, "en"), { recursive: true });
await mkdir(path.join(output, "fr"), { recursive: true });
await cp(path.join(root, "site/index.html"), path.join(output, "index.html"));
await cp(path.join(root, "site/en/index.html"), path.join(output, "en/index.html"));
await cp(path.join(root, "site/fr/index.html"), path.join(output, "fr/index.html"));
await cp(path.join(root, "privacy.html"), path.join(output, "privacy.html"));
await writeFile(path.join(output, ".nojekyll"), "");

console.log("AYHEM Vercel static output prepared in ./_site");
console.log("Routes: /, /en/, /fr/, /app/");
