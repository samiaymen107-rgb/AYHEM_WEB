# AYHEM — $100K Commercial Value Path

**Status:** strategy and execution scorecard; planning baseline dated 2026-12-14.  
**Target:** build evidence that could support a USD 100,000 enterprise value or acquisition discussion.  
**Important:** this is a target, not a current valuation, promise, offer, or guarantee. A buyer or independent valuation professional must assess the evidence and market conditions.

## 1. The commercial thesis

AYHEM should be sold as a dependable multilingual assistant platform with controlled memory, evidence-aware reasoning, privacy boundaries, and integration options — not as a large collection of repositories or a generic chatbot.

The initial commercial offer should be narrow enough to demonstrate and support:

1. **AYHEM Core:** multilingual assistant experience, user-controlled memory, source-aware answers, and reliable account/privacy controls.
2. **AYHEM Private / Enterprise:** tenant isolation, administrative controls, agreed integrations, deployment options, and support — only after those capabilities are implemented and independently tested.
3. **Vertical proof of concept:** one focused workflow, initially a synthetic-data Banking Intelligence demonstration. This is a discovery hypothesis, not a claim of bank partnership, regulatory approval, or production banking capability.

Do not sell planned features as available. Keep the current Free experience useful and keep privacy, consent, export, deletion, and security controls outside any paywall.

## 2. Current evidence baseline (2026-12-14)

| Area | Evidence currently available | Commercial interpretation |
|---|---|---|
| Product code | Eight related repositories have been inventoried; seven are core AYHEM repositories and one is a supporting website template. | Architecture exists, but repository count is not product-market fit. |
| Memory backend | Supabase project AYHEM-CLOUD-MEMORY reports ACTIVE_HEALTHY. Public memory, document, project, conversation and related tables were inspected; listed core tables have RLS enabled. | Useful technical foundation; requires repeatable cross-user isolation tests and operational evidence. |
| Usage data | Current inspected database snapshot showed 11 memory rows and 1 document row; projects, decisions, conversations and messages were empty at inspection. | This does not establish active users, retention, or product usage. Treat as a technical snapshot only. |
| Security | Supabase security/performance/health checks completed. Leaked-password protection warning remains visible; the app has a separate HIBP k-anonymity check in selected password flows. | Document the coverage gap; do not claim the native Supabase feature is enabled. |
| Web deployment | Vercel production-target deployment is READY, but project metadata reports live=false and SSO protection enabled for deployments except custom domains. | Not yet evidence of an unrestricted public commercial launch. Do not disable SSO merely to improve appearance. |
| Monetization | Existing Free/Plus and entitlement documents describe a planning/prototype state; no completed end-to-end purchase flow has been verified. | No verified subscription revenue or paid entitlement system. |
| Language corpus | Draft PR #5 proposes 141 synthetic, unreviewed records across three seed files; CI passed structural validation on the PR head. | Test fixtures only; not native-validated language data and not training-ready. |
| Market proof | No verified paid pilot, signed customer contract, ARR, renewal, or customer retention evidence was established in this review. | Commercial traction is the largest valuation gap. |

Update this table only when new evidence is independently verified. Never convert a planned feature, synthetic fixture, successful build, or unsigned conversation into a customer or revenue claim.

## 3. What could support a USD 100,000 target

There are two different routes. They must not be confused.

### Route A — revenue-supported software business

Build recurring revenue that a buyer can verify. For internal planning arithmetic only, USD 30,000 in annual recurring revenue multiplied by an illustrative 3.3x revenue factor equals approximately USD 99,000. The factor is not a market benchmark or a promise; an actual multiple depends on growth, retention, gross margin, concentration, risk, IP rights, and market comparables.

Possible customer-count arithmetic to test — not prices to announce:
- 3 enterprise customers averaging USD 10,000 annual recurring revenue each; or
- 6 smaller business customers averaging USD 5,000 annual recurring revenue each.

Use actual willingness-to-pay research to set offers. A signed contract and collected recurring revenue are stronger evidence than a forecast or verbal interest.

### Route B — IP / strategic acquisition

A buyer may value the code, product architecture, integrations, documentation, brand, and transferability even before substantial recurring revenue. This route requires:
- clear ownership and contributor assignment records;
- an inventory of open-source and third-party licences;
- provider/model terms review and documented dependency boundaries;
- a working demonstration that a buyer can independently test;
- security, privacy, backup, and recovery evidence;
- clear asset-transfer, support, and transition scope;
- written buyer interest or competing offers where possible.

A large codebase alone does not establish a USD 100,000 asset value.

## 4. Build sequence and acceptance gates

### Gate 1 — one reliable product (first priority)

- Select the smallest commercially valuable user journey: register, ask a question, receive a grounded response, deliberately save a memory, retrieve it later, correct/delete it, and export/delete the account data.
- Inventory every user-visible feature as **live**, **experimental**, or **planned**, with a route, test, and evidence link.
- Test Arabic, Tunisian Arabic, French, and English as the first supported language set. Expand other varieties only with native-speaker review and rights-cleared data.
- Measure response success, latency, failed requests, memory retrieval accuracy, and per-user isolation.
- Preserve clear source/evidence labels; the assistant must say when it does not know.
- Keep the existing Android release and production web application stable while work proceeds on isolated branches.

**Gate 1 passes only when** the core journey is repeatable on a clean test account, critical tests pass, data export/deletion is verified, and no unresolved critical security finding remains.

### Gate 2 — defensible trust and operations

- Complete server-side authorization tests for every privileged operation.
- Verify that one test user cannot read, change, export, or delete another user's data.
- Add abuse controls, rate limits, error handling, audit events without secrets, and documented incident response.
- Validate backup and restore in a non-production environment.
- Review secret exposure and rotate affected credentials through their provider consoles when necessary.
- Resolve the leaked-password protection gap or document the exact compensating controls and their limitations.
- Obtain independent security testing before enterprise claims or sensitive-data pilots.

**Gate 2 passes only when** evidence is reproducible and reviewed; a passing linter alone is not sufficient.

### Gate 3 — buyer-ready demonstration

- Prepare a clean demo tenant using synthetic or explicitly consented test data.
- Create three short demonstrations: multilingual conversation, user-controlled memory with provenance, and one vertical workflow.
- Provide an architecture diagram, data-flow map, security summary, deployment options, known limitations, and support boundaries.
- Add a clear request-a-demo/contact path only after the contact destination and privacy handling are verified.
- Do not expose private repositories, credentials, production data, or internal security details in a public demo.

**Gate 3 passes only when** an external evaluator can complete the demo without founder intervention and can distinguish implemented features from roadmap items.

### Gate 4 — paid market validation

- Conduct at least 15 structured discovery conversations with qualified target buyers across one chosen customer segment.
- Record the buyer role, pain point, existing alternative, decision process, security requirements, budget signal, and next step.
- Seek at least 3 written pilot-intent statements and convert at least 2 into scoped paid pilots.
- Define a pilot acceptance test, delivery timeline, support commitment, data boundary, and IP ownership terms.
- Measure actual usage and customer outcomes; do not claim savings unless measured and accepted by the customer.

**Gate 4 passes only when** there is collected payment or a signed paid pilot contract. Expressions of interest alone are not revenue.

### Gate 5 — valuation dossier

Prepare a buyer-ready data room containing:
- product demo and verified feature matrix;
- repository and architecture inventory;
- IP ownership and third-party licence schedule;
- security and privacy evidence;
- uptime, latency, reliability, and test reports;
- customer contracts, pilot results, references with permission, and pipeline stages;
- ARR, gross margin, customer concentration, churn/renewal, and cost-to-serve;
- operating costs, provider dependencies, support burden, and transition plan;
- a transparent valuation model with downside/base/upside cases and comparable transactions sourced at the time of valuation.

Do not present the USD 100,000 target as achieved until an independent buyer offer or a defensible valuation analysis supports it.

## 5. Scorecard — update from evidence, not estimates

| Metric | Current verified baseline | Target gate |
|---|---:|---:|
| Repeatable core user journey | Not yet evidenced end-to-end in this review | 100% pass on defined acceptance tests |
| Cross-user isolation | RLS is enabled on inspected core tables; full adversarial test result not verified here | All negative isolation tests pass |
| Critical security findings | No full independent audit result available | Zero unresolved critical findings |
| Native-reviewed language examples | 0 confirmed in the current synthetic seed batches | Reviewed, licensed set for launch languages |
| Paid pilots | 0 verified in this review | At least 2 paid pilots |
| Signed pilot-intent statements | 0 verified in this review | At least 3 |
| Recurring revenue | Not verified | Internal planning waypoint: USD 30,000 ARR |
| Customer retention | Not verified | Track cohort retention and renewals after launch |
| Gross margin / cost per active customer | Not verified | Measured and sustainable before scaling |
| Buyer-ready evidence room | Not complete | Complete and independently reviewable |

## 6. Immediate work order

1. Finish and review the existing commercial readiness and entitlement architecture; do not implement billing until the provider, legal terms, unit economics, and server-side verification path are approved.
2. Complete the feature inventory and end-to-end core journey tests in isolated development branches.
3. Resolve the production access/deployment status deliberately; keep SSO protection in place until a reviewed public-access plan and domain strategy exist.
4. Build a synthetic-data enterprise demo and a concise technical/commercial dossier.
5. Choose one buyer segment for discovery rather than pitching every industry at once.
6. Obtain paid pilot evidence before spending time on broad feature expansion or speculative valuation claims.

## 7. Decision and safety boundaries

- This plan does not authorize a production deployment, disabling SSO, changing production Supabase settings, importing corpus data, enabling training, creating billing products, spending money, or contacting customers.
- Code and documentation changes must remain isolated in reviewed branches and pull requests.
- No automatic data deletion, ownership transfer, credential rotation, or irreversible operation.
- No claim of bank partnership, regulatory compliance, native-language accuracy, security certification, active subscription, or USD 100,000 valuation without supporting evidence.
- The founder retains final approval for contracts, pricing commitments, public launch, production changes, and transfer or sale of IP.

## 8. Review cadence

Review this scorecard after each completed gate. Record the date, evidence links, test results, unresolved risks, and decision owner. Increase the target only when the evidence improves; do not substitute activity volume for customer value.
