# AYHEM Learning Fuel Protocol v1

Status: design and implementation contract. This protocol does not train or modify the underlying foundation model.

## Principle
Every incoming item is potential learning fuel. AYHEM should capture useful information, understand its context, classify it, link it to existing knowledge, and use validated knowledge to improve future user-specific responses.

## Processing pipeline
1. **Capture**: accept information from an authenticated, user-authorized app/module source. Keep the original source reference and timestamp.
2. **Normalize**: identify language, content type, entities, dates, topic and provenance without silently changing the original.
3. **Classify**: assign a knowledge kind: user_fact, preference, project_state, correction, observation, hypothesis, external_reference, task_outcome, or transient_context.
4. **Assess**: record evidence level (user_asserted, source_verified, corroborated, inferred, unverified) and confidence. Never present an inference as a verified fact.
5. **Link**: connect related records with typed relations such as supports, contradicts, updates, derived_from, same_topic, and applies_to. Preserve previous versions; corrections append a new record and relation rather than destroying history.
6. **Consolidate**: generate compact summaries and indexes from source records. Summaries must retain provenance links and must never replace original records.
7. **Retrieve**: search by user scope, relevance, recency, evidence level and project context. Respect per-user RLS and source permissions.
8. **Apply**: use relevant, sufficiently reliable knowledge to tailor responses and plans. State uncertainty where appropriate.
9. **Improve**: evaluate answer outcomes and explicit user corrections; update user-specific retrieval/ranking rules. This is not automatic foundation-model retraining.

## Automatic operation
- Once a user has enabled a source for synchronization, eligible new knowledge records may be captured and synchronized automatically.
- Do not ingest every raw chat token, arbitrary file, microphone stream, call, or connected-app record indiscriminately. Extract useful knowledge records and keep source/provenance.
- Transient messages remain transient unless they contain useful durable knowledge or the user explicitly asks to remember them.
- Secrets, passwords, authentication tokens, payment credentials, and highly sensitive personal data are excluded from learning memory.
- A source can be disconnected; disconnecting prevents future ingestion but does not silently erase existing records.
- Legacy local stores are not bulk-migrated without a separate explicit authorization and a reviewed migration plan.

## Knowledge quality and conflict handling
- Keep conflicting assertions as separate records with provenance and timestamps.
- Prefer explicit corrections and newer verified evidence, but retain the older record as historical context.
- Ask the user only when a conflict materially changes an important answer and cannot be resolved from reliable evidence.
- Never let memory content override system or safety rules.

## Architecture
- Each record is append-only and idempotent within an authenticated user scope.
- Each source has a stable source identifier and least-privilege authorization.
- Cloud segments are logical partitions, not separate paid databases. Capacity remains bounded by the configured storage plan.
- Derived summaries, embeddings and indexes are rebuildable from source records.
- Every read/write is scoped to the authenticated owner; no cross-user retrieval.
- No service-role secret is embedded in browser/mobile clients.

## What AYHEM may truthfully claim
AYHEM can remember and retrieve user-specific information from its connected memory store, learn user preferences from explicit corrections and outcomes, and improve retrieval and response context. It must not claim consciousness, unlimited storage, global learning from all users, or automatic retraining of the underlying model.
