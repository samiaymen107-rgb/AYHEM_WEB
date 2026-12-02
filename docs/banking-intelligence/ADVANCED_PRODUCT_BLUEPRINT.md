# AYHEM Banking Intelligence — Product Blueprint

**Status:** Advanced local demonstration / product-development branch  
**Release boundary:** Synthetic data only. No bank connection, no production finance migration, no financial advice, no fraud-detection claim.

## Product ambition

Build AYHEM as a bank-agnostic financial intelligence product for individuals, SMEs and, later, regulated financial institutions. The differentiator is explainable financial understanding in Arabic/Tunisian Arabic and French, with a clear path to English and institution-specific terminology.

## What this development increment adds

The standalone prototype at `prototypes/ayhem-banking-intelligence/index.html` is upgraded from a simple transaction table to a multi-workspace financial cockpit:

- Executive dashboard: income, expenses, net cash flow, monthly averages and category mix.
- Transaction ledger: search, type/category/period filters, manual entry, deletion, CSV import preview/validation/confirmation, CSV export and JSON backup.
- Intelligence center: monthly comparisons, expense concentration, large-transaction review signals and explainable rule-based observations.
- Planning workspace: user-defined category budget limits and a savings-goal progress view.
- AYHEM Copilot: local question answering over the visible synthetic ledger, with Arabic/Tunisian, French and English keyword coverage.
- Responsive RTL-first layout and accessible labels/status announcements.

All calculations run in the browser. Budgets and goals are currently in memory only. CSV import is reviewed before it is applied. The product must continue to label demo data clearly.

## Commercial product modules (target architecture)

### 1. Customer financial cockpit
- Multi-account and multi-currency ledger, balance reconciliation and cash-flow calendar.
- Recurring income/expense detection with user confirmation.
- Merchant normalization, editable categories, rules and bulk operations.
- Personal and SME views, configurable reporting periods and exportable statements.

### 2. Explainable intelligence
- Natural-language questions in Tunisian Arabic, Modern Standard Arabic and French.
- Monthly/quarterly comparisons, spending drivers, cash-flow forecasts with confidence ranges.
- Subscription and recurring-payment detection, unusual-transaction triage and duplicate candidates.
- Every insight must show its evidence, calculation, date range and uncertainty; no black-box financial claims.

### 3. Planning and decision support
- Envelope/category budgets, savings goals, cash runway and scenario planning.
- SME receivables/payables, invoice cash-flow scenarios and operating-cost tracking.
- Alerts are configurable and must distinguish a mathematical threshold from financial advice.

### 4. Secure data platform
- Strict tenant and user isolation; server-side authorization; least-privilege service roles.
- Encryption in transit and at rest, secrets outside source control, audit trail and retention controls.
- Idempotent import pipeline, schema validation, malware-safe file handling, rate limits and abuse monitoring.
- Data export/deletion workflows and documented backup/restore drills.
- Never accept a client-supplied owner identifier as authorization.

### 5. Institution / open-banking integration (later gated phase)
- No scraping, credential collection or automated access to bank portals.
- Integrate only through a bank-approved API, licensed aggregator or signed institutional interface.
- Obtain written partner authorization, API specifications, security review, data-processing terms and applicable regulatory/legal assessment before any live financial data.
- Keep bank credentials and authentication challenges out of AYHEM. Use delegated consent and tokenized authorization flows where supported.

## Proposed delivery gates

| Gate | Deliverable | Acceptance criteria |
|---|---|---|
| G0 — Demo quality | Standalone cockpit | Browser testing, keyboard/mobile checks, import/export fixtures, arithmetic and date edge cases |
| G1 — Private beta | Authenticated personal workspace | Threat model, RLS tests, tenant isolation, audit events, backup/restore and privacy controls |
| G2 — Intelligence | Multilingual AI copilot | Grounded answers with cited transaction evidence, prompt-injection defenses, evaluation set and safe fallback |
| G3 — SME edition | Business cash-flow and reports | Roles, organization tenancy, invoice workflows, accounting export validation |
| G4 — Institutional pilot | Approved partner connector | Written authorization, sandbox certification, security/legal sign-off and incident runbook |
| G5 — Commercial launch | Operable SaaS | Terms/privacy, support process, billing, monitoring, SLOs, incident response and independent security assessment |

## Next engineering priorities

1. Add automated browser tests for dashboard arithmetic, filters, CSV quoting/invalid rows, duplicate imports, budgets, goals and assistant answers.
2. Separate UI, domain calculations, import parser and reporting modules; add typed schemas and deterministic unit tests.
3. Persist user preferences and planning data only after a privacy-preserving storage design is approved.
4. Add multilingual intent/entity handling and answer evidence (the exact transaction IDs and calculations behind each answer).
5. Add secure server-side AI orchestration only after threat modelling, data minimization and user consent.
6. Extend the existing isolated finance data adapter/migration only through a reviewed PR and dedicated test database. Do not apply a migration to production as part of a demo upgrade.

## Explicit non-goals for this increment

- No connection to STB or any other bank.
- No real account statements or credentials.
- No production database migration or modification of AYHEM authentication/memory.
- No claims of fraud detection, credit scoring, regulatory compliance or investment advice.
- No promise that this demo is ready for a regulated banking deployment.

## Commercial positioning

**AYHEM Banking Intelligence** — *Votre argent, enfin expliqué. فلوسك مفهومة، قرارك أوضح.*

Position the first sellable offer as a privacy-conscious financial operations and reporting assistant for individuals and small businesses, then pursue bank/institution pilots only through authorized procurement and integration routes.
