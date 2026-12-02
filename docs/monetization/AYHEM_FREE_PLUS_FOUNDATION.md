# AYHEM Free / Plus — Product Foundation

**Status:** design and isolated prototype only  
**Branch:** `feature/ayhem-free-plus-foundation-20261202`  
**Production impact:** none  
**Billing:** disabled  
**Prices:** not set

## Product decision

AYHEM follows a Freemium model:
- **AYHEM Free** remains useful without payment.
- **AYHEM Plus** is an optional future subscription for additional capabilities.
- No ads are introduced into the core experience as part of this phase.
- No automatic charge, trial conversion, or renewal may occur without clear user notice and valid consent.

## Proposed feature boundaries

| Capability | Free | Plus | Current state |
|---|---|---|---|
| Core chat | Yes | Yes | Existing app capability; preserve current limits |
| Basic organization/tasks | Yes | Yes | Subject to actual shipped capability |
| Existing privacy and consent controls | Yes | Yes | Never paywalled |
| Expanded usage limits | No | Planned | Not implemented |
| Advanced document tools | No | Planned | Not implemented |
| Advanced reports and analytics | No | Planned | Not implemented |

This is a product proposal, not a claim that every listed capability is currently shipped. The isolated prototype labels proposed Plus capabilities as planned and unavailable.

## Non-negotiable safeguards

1. Never remove or degrade the existing Free experience to force an upgrade.
2. Never put privacy, data export/deletion, security, account access, or consent controls behind a paywall.
3. Never use a client-side tier flag as authorization. Paid entitlements must be derived and checked server-side.
4. No billing SDK, merchant integration, purchase screen, checkout, payment collection, or automatic renewal in this phase.
5. No database migrations, Supabase settings, Auth, RLS, Edge Functions, secrets, or user records may be changed in this phase.
6. Do not inspect or store payment credentials, card data, bank credentials, or identity documents.
7. Keep all prototypes isolated from production app routes and real user data.
8. Prices, quotas, feature caps, refunds, cancellation, taxes, and country availability remain undecided pending legal, platform, and commercial review.

## Technical sequence

### Phase A — isolated foundation (this branch)
- Publish the feature matrix and product decisions.
- Add a standalone, data-free prototype.
- Add a pure client-side catalog for displaying plan labels only.
- Add automated tests proving the catalog does not activate paid features or implement billing.

### Phase B — architecture proposal (not yet authorized for production)
- Define server-side entitlement contract and versioning.
- Define grace periods, expiry, cancellation, refunds, and support states.
- Threat-model forged client claims, replay, duplicate receipts, account switching, and offline access.
- Define data minimization and consent behavior for each Plus capability.
- Review platform payment rules and Tunisia availability.

### Phase C — implementation gate
Requires separate review before any production changes:
- approved Huawei identity and applicable Merchant Service eligibility;
- approved payment provider and platform rules for each distribution channel;
- server-side receipt validation and entitlement enforcement;
- tests for user isolation, refunds, expiration, cancellation, and service failures;
- privacy/legal review and rollback plan.

### Phase D — release gate
Requires explicit release approval after QA. A successful prototype or CI run is not a published or monetized app.

## Acceptance criteria for this foundation
- Prototype is standalone and does not load the AYHEM production application.
- No network requests or payment SDKs are used.
- No personal or financial data is requested or stored.
- Plus is clearly marked planned/unavailable; price is not invented.
- Free privacy controls are shown as available to both plans.
- Main branch, Supabase production, authentication, and memory remain untouched.
