# AYHEM — Firecrawl / Vercel / Supabase integration

## What this adds

The Vercel serverless route `POST /api/integrations/firecrawl` is a server-side gateway. It validates the caller's Supabase access token before making a Firecrawl search request. The Firecrawl credential remains server-side and is never returned to the browser.

The route accepts only an explicit search query and a result limit (clamped to 1–5). It does not ingest AYHEM conversations, write to Supabase tables, or store search results.

## Required Vercel environment variables

Add these to the Vercel project `ayhem` under Settings → Environment Variables. Configure Preview first; after successful review, configure Production separately.

| Variable | Value | Type |
|---|---|---|
| `SUPABASE_URL` | `https://qmasgqvfnjlticwmovpn.supabase.co` | Encrypted |
| `SUPABASE_PUBLISHABLE_KEY` | The existing public Supabase publishable key from the approved AYHEM browser config | Encrypted |
| `FIRECRAWL_API_KEY` | A newly generated Firecrawl API key from the Firecrawl account dashboard | Sensitive / Encrypted |

Do not put a Firecrawl key, Supabase secret key, or service-role key in browser JavaScript, GitHub, logs, or chat. Do not reuse a key that may have been exposed.

## Activation sequence

1. Merge this code only after the PR checks and source review pass.
2. Add the three environment variables to Vercel Preview.
3. Deploy a Preview build and test with a valid signed-in AYHEM session.
4. Confirm unauthenticated and cross-origin requests are rejected.
5. Only after Preview passes, add the same variables to Production and deploy through the normal reviewed release process.
6. Keep the Supabase database and existing Edge Functions unchanged; this route uses Supabase Auth only to validate the caller.

## Current status

The GitHub → Vercel repository link already exists. The Vercel project currently reports no visible project environment variables. This code therefore returns `INTEGRATION_NOT_CONFIGURED` until the required values are added. Firecrawl's connected ChatGPT tool credential cannot be copied automatically into Vercel by this integration; create a dedicated API key in Firecrawl and add it directly in Vercel's secret environment-variable UI.

## Privacy and limits

- Only an explicit query submitted to this endpoint is sent to Firecrawl.
- No conversation history, memory, user profile, or AYHEM DATA corpus is forwarded.
- The endpoint requires a valid Supabase bearer session and rejects cross-origin browser calls.
- Search result count is clamped to five.
- No persistent search history or database writes are performed.
- A per-user rate limiter and production monitoring are still required before broad public activation.
