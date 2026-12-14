/**
 * Free leaked-password screening using Have I Been Pwned Pwned Passwords.
 *
 * Privacy: only the first five hex characters of the SHA-1 digest are sent.
 * The complete password and the remaining digest are compared locally.
 * This browser-side check improves AYHEM's own forms but is not an Auth
 * server-side policy: direct calls to Supabase Auth can bypass it.
 */
const HIBP_RANGE_URL = "https://api.pwnedpasswords.com/range/";
const REQUEST_TIMEOUT_MS = 10000;

async function sha1Hex(value) {
  if (!globalThis.crypto?.subtle || typeof TextEncoder === "undefined") {
    throw new Error("PASSWORD_CHECK_UNAVAILABLE");
  }
  const bytes = new TextEncoder().encode(value);
  const digest = await globalThis.crypto.subtle.digest("SHA-1", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

export async function isPasswordPwned(password) {
  if (typeof password !== "string" || password.length === 0) {
    throw new Error("PASSWORD_REQUIRED");
  }

  const digest = await sha1Hex(password);
  const prefix = digest.slice(0, 5);
  const suffix = digest.slice(5);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response;
  try {
    response = await fetch(HIBP_RANGE_URL + prefix, {
      method: "GET",
      headers: {
        "Add-Padding": "true",
        "Accept": "text/plain",
      },
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
    });
  } catch {
    throw new Error("PASSWORD_CHECK_UNAVAILABLE");
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) throw new Error("PASSWORD_CHECK_UNAVAILABLE");

  const body = await response.text();
  return body.split(/\r?\n/).some(line => {
    const separator = line.indexOf(":");
    if (separator < 0) return false;
    return line.slice(0, separator).trim().toUpperCase() === suffix;
  });
}

export async function assertPasswordNotPwned(password) {
  if (await isPasswordPwned(password)) {
    throw new Error("PASSWORD_FOUND_IN_BREACH");
  }
}
