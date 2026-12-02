# D17 → AYHEM: safe read-only test path

**Status:** design and manual-import pilot only. This is not an authorized D17 API integration.

## What official D17 materials establish

The Tunisian Post describes D17 as supporting e-Dinar account management and a transaction journal/history. Its published terms describe the journal as containing transaction identification, value, timestamp, amount and commission. The terms also require the D17 PIN to remain secret and describe D17 as a personal service; the published French terms include restrictive wording about confidential, private, non-commercial use.

AYHEM must therefore not automate D17 login, capture credentials/OTP/PIN, scrape private app traffic, replay sessions, bypass controls, or claim an official integration. Before any commercial connector, obtain written clarification/authorization from La Poste Tunisienne and its technical/security team.

## Phase 1 — personal, read-only data test

1. The account holder opens the official D17 app themselves.
2. The account holder views the transaction journal and obtains a statement/export only if D17 officially offers one. Do not assume a CSV export exists.
3. If no supported export exists, manually transcribe a small test set into the supplied AYHEM template. Use a few transactions and redact identifiers and personal counterparties.
4. Normalize the data to the template columns:
   - `date`: `YYYY-MM-DD`
   - `description`: short neutral description; remove names, phone numbers and account identifiers
   - `type`: `income` or `expense`
   - `category`: user-selected category
   - `amount`: positive decimal in TND; use dot decimal separator
5. Import in the AYHEM demo. Inspect the preview, row count, dates, signs, fees and totals before confirming.
6. Compare AYHEM's totals against the D17 journal for the same date range. Keep the test read-only: no transfer, recharge, bill payment or merchant payment from AYHEM.

## Data minimization and handling

- Never send D17 PIN, app passcode, OTP, full card number, CIN, phone number, full account number, QR payment code or login screenshots.
- Prefer a synthetic sample first. For a real-data test, redact names, transaction references and all identifiers before sharing any file.
- The current demo runs its analysis in the browser and does not connect to D17. Do not upload a real statement to an untrusted public website.
- Do not commit real statements, screenshots, tokens, credentials or personal transaction data to GitHub.
- Treat imported records as personal financial data. Define consent, retention, deletion, encryption, access control and incident response before any cloud persistence.
- The current prototype is not a regulated financial service, accounting system, fraud detector or source of authoritative balances.

## Phase 2 — format adapter after a sample is available

Only after reviewing a redacted sample that the account holder is permitted to share:
- implement a deterministic D17 statement parser for the exact observed format;
- validate date, currency, sign, fee, reference and duplicate behavior;
- preserve the original amount and commission as separate fields if the statement distinguishes them;
- show a preview and require explicit confirmation;
- add fixture-based tests with synthetic data;
- keep the adapter isolated from AYHEM authentication, memory and production Supabase.

Do not infer undocumented columns or invent a D17 export/API format.

## Phase 3 — official integration (separate approval gate)

A direct connector requires, at minimum:
- written authorization from La Poste Tunisienne for the intended personal/commercial use;
- official API/SDK documentation and sandbox credentials issued to the integration partner;
- delegated authorization/consent that does not disclose the user's D17 PIN or OTP to AYHEM;
- security, privacy, legal and operational review;
- documented read scopes, rate limits, revocation, audit and incident procedures.

If La Poste does not offer an authorized read API, retain the manual statement-import route. Never automate the consumer D17 app as a workaround.

## Acceptance checklist for the first test

- [ ] Use a synthetic CSV first.
- [ ] Validate import preview and totals.
- [ ] Validate duplicate detection strategy (not yet a D17-specific feature).
- [ ] Compare a redacted, account-holder-prepared sample against the D17 journal.
- [ ] Confirm AYHEM performs no payment or account-changing action.
- [ ] Delete test data after validation if the user does not want it retained.
