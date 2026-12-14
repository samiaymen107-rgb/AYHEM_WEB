/**
 * AYHEM browser integration for Supabase Auth CAPTCHA using Cloudflare Turnstile.
 * Only the public site key belongs in public-config.js. The secret is configured
 * in Supabase Dashboard > Authentication > Bot and Abuse Protection.
 */
let widgetId = null;
let token = null;
let scriptPromise = null;

function siteKey() {
  return String(globalThis.window?.AYHEM_SUPABASE?.turnstileSiteKey || "").trim();
}

export function isAyhemCaptchaEnabled() {
  return Boolean(siteKey());
}

function loadTurnstile() {
  if (globalThis.window?.turnstile) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-ayhem-turnstile="true"]');
    const script = existing || document.createElement("script");
    const fail = () => reject(new Error("CAPTCHA_UNAVAILABLE"));
    script.addEventListener("load", resolve, { once: true });
    script.addEventListener("error", fail, { once: true });
    if (!existing) {
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.dataset.ayhemTurnstile = "true";
      document.head.appendChild(script);
    }
  }).catch(error => {
    scriptPromise = null;
    throw error;
  });
  return scriptPromise;
}

export async function initializeAyhemCaptcha() {
  const key = siteKey();
  if (!key) return false;
  const container = document.getElementById("ayhemTurnstile");
  if (!container) throw new Error("CAPTCHA_CONTAINER_MISSING");
  await loadTurnstile();
  if (widgetId === null) {
    widgetId = window.turnstile.render(container, {
      sitekey: key,
      theme: "auto",
      callback: value => { token = value; },
      "expired-callback": () => { token = null; },
      "error-callback": () => { token = null; },
    });
  }
  return true;
}

export async function getAyhemCaptchaToken() {
  if (!siteKey()) return null;
  await initializeAyhemCaptcha();
  if (!token) throw new Error("CAPTCHA_REQUIRED");
  return token;
}

export function resetAyhemCaptcha() {
  token = null;
  if (widgetId !== null && globalThis.window?.turnstile) {
    try { window.turnstile.reset(widgetId); } catch { /* The next render can recover. */ }
  }
}
