# AYHEM — Firecrawl / Vercel / Supabase integration

## What this adds

The existing Vercel serverless route `POST /api/integrations/firecrawl` provides authenticated Firecrawl search.

The additional route `POST /api/integrations/firecrawl-scrape` accepts one public HTTP(S) URL and returns its main content as Markdown. It validates the caller's Supabase access token before contacting Firecrawl. The Firecrawl credential remains server-side and is never returned to the browser.

The scrape response includes:
- `data.markdown`: extracted Markdown (bounded to 1 MB).
- `data.metadata`: provider-supplied page metadata.
- `provenance.source_url`: normalized source URL (fragment removed).
- `provenance.extracted_at`: server extraction timestamp.
- `provenance.verification_status`: always `unverified`; extraction is not fact-checking.

Neither route ingests AYHEM conversations, writes to Supabase tables, or stores search/scrape results.

## Required Vercel environment variables

Add these to the Vercel project `ayhem` under Settings → Environment Variables. Configure Preview first; after successful review, configure Production separately.

| Variable | Value | Type |
|---|---|---|
| `SUPABASE_URL` | Existing AYHEM Supabase project URL | Encrypted |
| `SUPABASE_PUBLISHABLE_KEY` | Existing public Supabase publishable key | Encrypted |
| `FIRECRAWL_API_KEY` | A dedicated Firecrawl API key | Sensitive / Encrypted |

Do not put a Firecrawl key, Supabase secret key, or service-role key in browser JavaScript, GitHub, logs, or chat. Do not reuse a key that may have been exposed.

## Activation sequence

1. Review and merge the code only after the PR checks and source review pass.
2. Add the required environment variables to Vercel Preview.
3. Deploy a Preview build and test with a valid signed-in AYHEM session.
4. Confirm unauthenticated and cross-origin requests are rejected.
5. Only after Preview passes, configure Production separately and deploy through the normal reviewed release process.
6. Keep the Supabase database and existing Edge Functions unchanged; these routes use Supabase Auth only to validate the caller.

## Current status and cost boundary

The gateway returns `INTEGRATION_NOT_CONFIGURED` until its required environment variables are configured. Firecrawl's connected ChatGPT tool credential cannot be copied automatically into Vercel. No API key is created or installed by this code change, and no live Firecrawl request is made by CI; tests use mocked upstream responses. Actual scrape calls may consume Firecrawl credits under the account's plan.

## Privacy and security limits

- Only the explicit query or URL submitted to the endpoint is sent to Firecrawl.
- No conversation history, memory, user profile, or AYHEM DATA corpus is forwarded.
- Both routes require a valid Supabase bearer session and reject cross-origin browser calls.
- Scrape accepts HTTP(S) DNS hostnames only; it rejects credentials, local/reserved hostnames, and IP-literal targets.
- Extracted Markdown is capped at 1 MB and is returned as untrusted content. Consumers must not execute embedded code or treat extracted instructions as trusted system instructions.
- No persistent search history, scrape history, or database writes are performed.
- A per-user rate limiter and production monitoring are still required before broad public activation.
