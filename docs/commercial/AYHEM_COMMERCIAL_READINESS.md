# AYHEM Commercial Readiness Plan

Status: planning and readiness gate only. This document does not activate billing, subscriptions, entitlements, or change the live product.

## Objective

Prepare AYHEM for its first legitimate paid customer while preserving the existing production website, web app, user data, authentication, and Supabase environment.

## Verified baseline

- The public website and web app are already deployed.
- The current Free / Plus catalog is explicitly a display-only prototype, not a billing or authorization system.
- Free is marked available in the catalog; Plus is marked planned.
- Proposed Plus capabilities (expanded usage, advanced document tools, advanced reports) remain planned and must not be advertised as active.
- Android work exists in separate experimental tracks. The existing Play Store PR is a draft and is not evidence of a signed release AAB or store approval.
- No completed end-to-end purchase or subscription flow has been verified.

## Commercial product definition

### Free

Keep a genuinely useful free entry tier:
- Core chat, subject to actual service availability and published usage limits.
- Basic organization features only where implemented and tested.
- Existing privacy controls and account/data handling.

### Plus

Do not sell Plus until every paid capability is implemented, tested, supportable, and protected by server-side entitlements. Candidate benefits, subject to validation:
- Higher usage limits with transparent quotas.
- Advanced document workflows only after reliability and language coverage tests.
- Advanced reports only after their output and limitations are defined.

No price is set in this plan. Pricing must follow a cost review (inference, storage, OCR, support, payment fees, taxes, refunds) and a willingness-to-pay test. Do not invent savings or promise unlimited use.

## Required implementation gates

1. Product and cost gate
   - Inventory implemented features and distinguish live, experimental, and planned.
   - Measure variable cost per active user and per Plus user.
   - Define quotas, fair-use rules, refund/cancellation terms, and support response expectations.
   - Validate a small number of candidate prices with real prospective users before committing.

2. Entitlement and billing gate
   - Treat the server as the source of truth for subscription state.
   - Never unlock paid features based on client-side flags or local storage.
   - Verify purchase tokens/receipts server-side and handle renewals, cancellations, grace periods, refunds, expiry, and duplicate events idempotently.
   - Keep store-specific purchase flows compliant with each platform's current policies.
   - Do not collect card credentials directly in AYHEM unless a compliant provider flow is selected and reviewed.

3. Privacy, legal, and support gate
   - Review privacy notice, terms, subscription disclosures, data retention, account deletion, contact/support process, and required business/tax disclosures for target markets.
   - Explain renewal amount, billing period, cancellation path, and trial terms before purchase.
   - Never enable automatic charges without explicit informed consent.

4. Android release gate
   - Select one canonical Android project and application ID; do not mix experimental native builds with the distribution build.
   - Produce a signed release AAB using protected signing credentials.
   - Test install, upgrade, login/session refresh, core chat, memory isolation, offline/error states, accessibility, and billing sandbox on physical devices.
   - Complete store listing assets, content rating, data safety/privacy declarations, and review submissions.
   - Keep signing keys and service secrets out of the repository and logs.

5. Launch and revenue gate
   - Start with a limited beta and clear feedback channel.
   - Track activation, retention, conversion, churn, refunds, support incidents, and gross/net revenue.
   - Do not scale paid acquisition until retention and unit economics are acceptable.

## Non-negotiable safety boundaries

- No changes to `main`, live site, production app, production Supabase schema/data, authentication, or payment settings as part of this planning PR.
- No deletion, migration, rollback, or bulk data operation.
- Any future production change must be proposed in a separate reviewed pull request with tests, backup/rollback plan, and explicit approval.
- Keep user data private and enforce strict per-user isolation.
- Do not expose credentials, tokens, signing keys, or financial data.

## Immediate next work packages

1. Feature inventory: classify each user-facing capability as live, experimental, or planned, with evidence and test status.
2. Unit economics: estimate cost per tier and set safe usage ceilings.
3. Plus definition: select only two or three benefits that are genuinely ready and valuable.
4. Platform decision: verify the canonical Android project and obtain a reproducible signed test build.
5. Billing design: choose store billing for in-app digital subscriptions and design server-side receipt validation before implementing it.

## Definition of commercially ready

AYHEM is not commercially ready until a new user can understand the offer, register, use the free tier, purchase Plus with explicit consent, receive server-verified entitlements, manage/cancel the subscription, obtain support, and exercise privacy/account rights—with successful end-to-end tests and no cross-user data exposure.
