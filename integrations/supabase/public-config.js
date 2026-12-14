/**
 * Public browser configuration only.
 * The publishable key is designed for client use and is constrained by RLS.
 * Never add a Supabase secret/service_role key to this file.
 */
window.AYHEM_SUPABASE = Object.freeze({
  url: "https://qmasgqvfnjlticwmovpn.supabase.co",
  anonKey: "sb_publishable_GB0GnqMhdTWnQTsTfL--AQ_boZuXaH3",
  turnstileSiteKey: "" // Public Cloudflare Turnstile site key; configure before enabling CAPTCHA in Supabase.
});
