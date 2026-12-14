# AYHEM Turnstile activation

The browser integration is prepared, but CAPTCHA is not active until both sides are configured.

1. In Cloudflare, create a Turnstile widget for the exact AYHEM website hostnames and copy its public Sitekey.
2. Put only that public Sitekey in `window.AYHEM_SUPABASE.turnstileSiteKey` in `integrations/supabase/public-config.js`.
3. In Supabase Dashboard, open Authentication → Bot and Abuse Protection → CAPTCHA protection, select Cloudflare Turnstile, enter the Secret Key, enable CAPTCHA, and save.
4. Test sign-up, password sign-in, and password-reset email requests. Requests without a valid token must be rejected by Supabase Auth.
5. Do not put the Secret Key in GitHub, browser configuration, issues, or chat.

The integration fails closed when a Sitekey is configured but the widget cannot produce a token. The current empty Sitekey means the browser widget is intentionally inactive until the real public key is added. Cloudflare account configuration and Supabase Auth dashboard settings cannot be changed by this repository-only patch.
