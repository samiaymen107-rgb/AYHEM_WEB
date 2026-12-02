# AYHEM Banking Intelligence — Product & Commercial Strategy

**Status:** Discovery / product definition  
**Target market:** Tunisian banks and financial institutions  
**First target account:** Société Tunisienne de Banque (STB)  
**Implementation principle:** Build an independent, bank-neutral product. STB is a target customer, not an assumed partner or buyer.

## 1. Product proposition

AYHEM Banking Intelligence is a multilingual customer-finance intelligence layer designed to help a bank explain account activity, organize spending, and provide useful financial insights through Arabic, Tunisian Arabic, and French.

It is not a core-banking system, payment processor, account aggregator, credit-decision engine, or substitute for a bank's official statements. Initial demonstrations use synthetic data or user-provided data with explicit consent.

## 2. Customer problem and value hypothesis

Potential value hypotheses to validate with banks:

- Reduce repetitive customer-support questions about transaction descriptions and fees.
- Help customers understand income, withdrawals, transfers, and recurring expenses.
- Offer accessible financial summaries in Arabic and French.
- Improve digital engagement without replacing existing banking channels.
- Give the bank an optional, modular assistant that can be integrated behind its security boundary.

These are hypotheses, not proven savings or approved STB requirements. They must be tested through interviews and a controlled proof of concept.

## 3. Initial product scope (MVP)

### Customer experience
- Manual transaction entry.
- Import of CSV/XLSX statements supplied by the user.
- OCR extraction from statement images/PDFs, with field-level confidence and a mandatory review screen.
- Categorization of transactions with editable categories.
- Income/expense summaries and monthly trends.
- Natural-language questions over the customer's own imported records.
- Arabic, Tunisian Arabic, and French interface/content.
- Exportable customer report.

### Bank-facing demonstration
- Synthetic-data demo tenant.
- Configurable transaction taxonomy and bank-specific description mapping.
- Read-only integration adapter contract; no live STB connection until written authorization and technical specifications are provided.
- Audit events for imports, corrections, exports, and assistant responses.
- Admin analytics limited to aggregated, non-identifying demonstration metrics.

### Explicitly out of scope for MVP
- Initiating transfers, payments, card actions, or account changes.
- Collecting or storing online-banking credentials, PINs, OTPs, card security codes, or session cookies.
- Screen-scraping or automated login to STB BANK / STBNet.
- Making lending, eligibility, fraud, or investment decisions.
- Training shared AI models on customer financial data.

## 4. Architecture principles

- Keep the existing AYHEM app and memory features isolated; Finance must use a separate module and separate data tables.
- Enforce tenant and user isolation at the database layer with RLS and least-privilege access.
- Store only the minimum financial fields required for the selected feature.
- Encrypt data in transit and at rest; never place secrets in browser code or Git.
- Make import operations idempotent and detect duplicates without silently discarding legitimate repeated transactions.
- Preserve source provenance: uploaded file reference, page/row, extraction confidence, user correction, and import timestamp.
- Require user confirmation before saving OCR/import results.
- Use synthetic or irreversibly anonymized data for demos, tests, screenshots, and sales material.
- Keep AI responses grounded in the user's authorized records; distinguish source facts from estimates and explanations.
- Provide retention, export, correction, and deletion workflows subject to applicable law and bank policy.

## 5. Security, privacy, and compliance workstream

Before any live-bank pilot, obtain qualified Tunisian legal and security review covering applicable banking secrecy, personal-data protection, cybersecurity, outsourcing/cloud hosting, cross-border processing, retention, incident response, and any required regulatory or bank approvals.

Required evidence for an institutional pilot:
- Data-flow and threat models.
- Role/permission matrix and RLS test evidence.
- Secure development and dependency review.
- Encryption and key-management design.
- Audit-log and incident-response plan.
- Vulnerability assessment / penetration test by a qualified independent provider.
- Data-processing, confidentiality, and service-level documentation.
- Hosting and subprocessor inventory.
- Business continuity and backup/restore evidence.

No statement of regulatory compliance or bank approval may be made until independently verified.

## 6. Commercial model to validate

Offer three possible procurement paths, subject to STB preference and procurement rules:

1. **Paid discovery / proof of concept:** fixed, limited scope using synthetic or bank-approved test data.
2. **Enterprise licence:** annual licence for bank-controlled deployment, with support and maintenance.
3. **Private deployment / managed service:** deployment in an environment approved by the bank, with negotiated support and service levels.

Do not quote a price until scope, hosting, integration effort, support obligations, security requirements, and procurement route are understood. Keep IP ownership, source-code escrow (if requested), custom-work ownership, and third-party licences explicit in the contract.

## 7. STB engagement plan

1. Research public STB digital, AI, procurement, and supplier requirements.
2. Identify the appropriate innovation, digital transformation, IT, data/AI, information-security, and procurement contacts through official channels.
3. Prepare a concise product brief and synthetic-data demonstration.
4. Request a discovery meeting; do not imply an existing relationship or endorsement.
5. Ask STB to define its use case, data boundary, hosting constraints, integration interfaces, security evidence, and procurement route.
6. Only then scope a paid or formally approved proof of concept.
7. Proceed to production only after written authorization, contract, security approval, and successful acceptance testing.

## 8. Success criteria

MVP acceptance:
- No access to live banking credentials or bank systems.
- Correct arithmetic and reproducible monthly summaries on a labelled test dataset.
- Import preview, user confirmation, provenance, and duplicate-handling tests pass.
- Cross-user and cross-tenant access tests pass.
- OCR uncertainty is shown rather than silently guessed.
- Arabic/French transaction explanations are reviewed against a fixed evaluation set.
- No unresolved critical/high security findings before an institutional pilot.

Commercial validation:
- At least five structured discovery interviews across potential bank/financial-sector stakeholders.
- One written statement of interest or a documented reason for rejection.
- A defined, bank-approved proof-of-concept scope before any claim of customer validation.

## 9. Delivery roadmap

| Phase | Deliverable | Gate |
|---|---|---|
| 0. Product definition | This strategy, user journeys, data model, threat model | Founder review |
| 1. Personal MVP | Manual entry, CSV/XLSX import, OCR review, summaries | Functional and isolation tests |
| 2. Bank demo | Synthetic dataset, bank-neutral taxonomy, demo environment | Demo acceptance |
| 3. Institutional readiness | Security, privacy, legal, hosting, support evidence | Independent review |
| 4. STB discovery | Product presentation and documented requirements | Written interest / procurement route |
| 5. Pilot | Approved integration and controlled test | Bank sign-off |

## 10. Positioning and claims

Approved positioning:
**AYHEM Banking Intelligence — multilingual financial understanding for digital banking.**

Use wording such as “designed for evaluation by Tunisian banks” and “STB is our first target institution.”

Do not say “STB partner,” “STB approved,” “STB customer,” “official STB integration,” or “STB will buy AYHEM” unless supported by written evidence.

## 11. Open decisions

- Preferred deployment: bank on-premises, bank-controlled cloud, or approved private cloud.
- Whether the bank wants a customer-facing assistant, an internal support copilot, or both.
- Required languages and dialect coverage.
- Approved data sources and integration interfaces.
- Procurement and vendor qualification route.
- Ownership and licensing terms for custom integrations.

---
**Change control:** This document defines product direction only. It does not change production application code, Supabase schema, customer data, authentication, or existing AYHEM memory features.
