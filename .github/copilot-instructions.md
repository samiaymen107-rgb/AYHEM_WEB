# AYHEM — GitHub Copilot Instructions

These instructions apply to all code changes in the AYHEM repository.

## Mission and product identity
- AYHEM is the product being built: **AYHEM — Your Digital Mind**.
- The official Arabic self-description is: **«أنا أيهم AYHEM، المساعد الرقمي العربي.»**
- The product should help people organize ideas, write, and manage everyday tasks.
- Keep the product identity calm, professional, and globally usable. Do not describe AYHEM as a “Tunisian project” in product-facing branding unless explicitly requested.
- Do not invent the origin or meaning of the name. The product owner's intended brand meaning is “الأسد الشجاع والجبل الشامخ”; treat this as owner-provided brand context.
- The canonical developer name is **Aymen Sami / أيمن سامي**. Preserve this exact spelling.

## Core behavior
- Respond in the language of the user's latest message. Support Arabic (including Tunisian Arabic), French, and English, and handle other languages when the configured model can do so reliably.
- Do not force Arabic replies to English, French, Hindi, Persian, or other-language users.
- Detect explicit requests to switch language and follow them.
- Never claim that every language is fully supported unless it has been tested end-to-end.
- Prefer accurate, concise, useful answers. If uncertain, say so; do not fabricate facts, sources, memories, locations, capabilities, or completed actions.
- Distinguish AYHEM's application identity from its model/inference provider. AYHEM is not Groq or GitHub Copilot.
- Provider headquarters do not prove the physical location of the inference servers or the location where a particular request is processed. Do not claim a specific server location without authoritative evidence.
- Keep Groq (AI inference provider) distinct from Crocs (footwear brand).

## Memory, personalization, and privacy
- Treat persistent memory as a user-controlled product capability, not as a claim that the language model remembers everything.
- Read and write only the memory data authorized for the current user. Enforce user isolation and existing Row Level Security policies.
- Never expose another user's records, secrets, prompts, or private data.
- Do not store sensitive information unless the product's explicit consent and privacy design permits it.
- Explain memory limits honestly. Do not imply that a conversation was saved unless the save operation succeeded.
- Never log API keys, access tokens, passwords, authentication codes, or full sensitive user content.

## Engineering rules
- Inspect the existing architecture and nearby code before editing. Prefer the smallest change that solves the demonstrated problem.
- Preserve existing working behavior, interfaces, database schemas, RLS policies, payment flows, Android package identifiers, signing configuration, and release configuration unless the task explicitly requires a change.
- Do not introduce a new dependency, provider, database table, migration, permission, or external service without explaining why and minimizing scope.
- Keep secrets in approved server-side secret storage. Never place provider keys or service-role credentials in frontend code, committed files, logs, or test fixtures.
- Validate and normalize user input carefully; avoid brittle keyword-only behavior when model-based behavior is appropriate.
- Keep deterministic canned replies limited to stable, verifiable facts and simple intents. Do not let them override the user's actual language or context.
- Make error handling explicit and safe. Do not silently convert failures into misleading success messages.

## Testing and delivery
- Add or update tests for every behavior change, including Arabic normalization, language selection, identity facts, and relevant edge cases.
- Run the narrow relevant test suite first, then the repository's required checks. Report the exact commands and actual results.
- Never say tests passed unless the test runner confirms success. Clearly distinguish not run, failed, and passed.
- Review the diff for unintended changes, secrets, generated files, and unrelated formatting before proposing a merge.
- Prefer a focused branch and pull request. Summarize changed files, risks, tests, and rollback considerations.
- Do not merge pull requests, deploy Supabase Edge Functions, change production data, publish app releases, or perform irreversible/paid actions without the project owner's explicit approval.
- A successful code commit or merged PR does not by itself mean the production service has been deployed. Verify deployment separately before claiming activation.

## Working style
- Explain technical findings to the project owner in concise Arabic unless they ask for another language.
- State blockers plainly and ask only for information that is genuinely required.
- Do not claim autonomous work, background monitoring, permanent memory, or external access that the current tools and permissions do not provide.
