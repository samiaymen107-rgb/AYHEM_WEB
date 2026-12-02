# AYHEM Server-Side Entitlements Architecture

Status: design only. No database, Edge Function, authentication, or production configuration has been changed.

## Existing backend facts checked 2026-12-02

- Supabase project `AYHEM-CLOUD-MEMORY` is `ACTIVE_HEALTHY`.
- Current public tables include user-scoped memory, document, conversation, sync, and rate-limit data; RLS is enabled on the listed public tables.
- Existing chat Edge Function `ayhem-openai-chat` is active at version 18 and requires JWT verification.
- The chat gateway already calls `ayhem_consume_rate_limit` with the caller's bearer token and a publishable/anon key. It fails closed when quota verification fails.
- The deployed gateway's rate limit is a temporary request-abuse limit, not a subscription entitlement.
- Current Edge Functions include chat, federation, account deletion, and TinyFish services; no dedicated billing or purchase-verification function was listed.
- No subscription, store-purchase, or entitlement table was present in the public table inventory.

## Required architecture

### 1. Product catalogue (server-owned)

Maintain a versioned product catalogue on the server:
- `free`: available by default.
- `plus_monthly`: unavailable until store product IDs, price, legal terms, and capabilities are approved.
- `plus_annual`: optional future product; do not create until economics and renewal obligations are understood.

Client UI may display catalogue information but cannot set its own plan or entitlement.

### 2. Suggested data model (new isolated migration only)

Design candidate tables in a separate reviewed migration:
- `ayhem_store_purchases`: provider, store product ID, opaque purchase token reference, user ID, purchase state, purchase time, expiry time, environment, last verification time.
- `ayhem_entitlements`: user ID, entitlement key, source purchase ID, effective start/end, status, updated timestamp.
- `ayhem_purchase_events`: provider event identifier, event type, received timestamp, processing status, idempotency key, minimal payload digest/metadata.

Store purchase tokens encrypted or in a protected representation appropriate to the platform verification design. Never log raw tokens. Apply strict RLS; clients must not be able to grant themselves entitlements or write verified purchase state.

Do not use user-editable `user_metadata` for authorization. Authorization must be derived from trusted server-verified records.

### 3. Server verification

- Android client launches Google Play Billing and submits the purchase token plus product identifier to an authenticated verification endpoint.
- The backend validates the token with Google Play Developer API using server-held credentials; the client response alone is never proof of payment.
- The backend verifies package name, product ID, purchase state, acknowledgement state, and expiry/renewal status.
- Use idempotent processing so retries or duplicate store notifications do not create duplicate entitlements.
- Reconcile renewals, cancellations, grace periods, refunds, revocations, expiry, and account changes.
- Acknowledge/consume purchases only according to the product type and verified store state.
- Store notifications are hints to re-query the authoritative store state, not standalone proof.

### 4. Feature enforcement

- The chat gateway and every paid server resource must ask the same server-side entitlement service.
- Keep existing abuse/rate-limit protection independent from commercial quotas.
- Fail closed: missing, malformed, stale, or unverifiable subscription state means Free access.
- Never trust a client-supplied `plan`, `is_plus`, quota, or entitlement flag.
- Enforce per-user ownership in every query and RPC. No cross-user lookups.

### 5. Client experience

- Show product price, billing period, renewal terms, and cancellation route before the purchase confirmation.
- Restore purchases.
- Show active, grace, cancelled-but-active-until-expiry, expired, and refund/revocation states accurately.
- Do not promise unlimited usage.
- Keep Free functional when store services are unavailable.

### 6. Testing gates

- Unit tests for invalid, expired, refunded, revoked, duplicated, and wrong-user purchases.
- Integration tests using store sandbox/test purchases.
- RLS tests proving user A cannot read/write user B purchase or entitlement rows.
- Replay/idempotency tests for duplicate notifications.
- Negative tests proving client plan tampering cannot unlock Plus.
- Regression tests for existing login, chat, rate limit, memory save/read, and deletion.
- No production rollout until all tests and rollback plan are reviewed.

## Implementation boundary

The current branch now includes a pure fail-closed policy module at `core/billing/entitlements.mjs` and nine unit tests at `tests/ayhem-entitlements.test.mjs`. The module only evaluates a server-loaded, provider-verified purchase record; it does not verify receipts, access the database, or grant production access. The next code PR must implement isolated database/function verification and tests. Production deployment is a separate step and requires an explicit deployment decision.

## Important

This document is not proof that a billing provider, merchant account, Google API service account, or subscription product is configured. Those prerequisites remain unverified.
