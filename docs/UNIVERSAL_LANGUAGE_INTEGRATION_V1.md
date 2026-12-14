# AYHEM Universal Language Integration v1

Status: integration contract and CI scaffold. This document does not claim that runtime language detection or dialect classification is already implemented.

## Goals

- Detect the language before composing a response; never silently guess when confidence is low.
- Represent language, regional locale, dialect label, confidence, and detection method separately.
- Preserve code-switching and mixed-language input rather than forcing a single label.
- Reply in the user's detected language and dialect when confidence is sufficient; otherwise ask one concise clarification only when the distinction changes the answer.
- Keep generated code, tests, and execution approval separate.

## Shared detection result

The canonical result is defined by `schemas/universal-language-detection.v1.schema.json`.

- `language`: ISO 639 language identifier where available.
- `locale`: BCP 47 locale where known (for example `en-GB`, not `en-UK`).
- `dialect`: descriptive dialect label; do not invent ISO/BCP 47 codes for dialects.
- `confidence`: calibrated value from 0 to 1. It must be measured by the detector; never fabricate it.
- `alternatives`: optional competing hypotheses for mixed or ambiguous text.
- `needs_clarification`: true only when uncertainty materially affects the response.

## Integration boundaries

1. Conversation engine consumes the detection result and selects response language/style.
2. Universal prompt builder receives validated language metadata and task context; it must not override safety or authorization rules.
3. AYHEM DATA remains a separate data project. This contract may be referenced by it, but corpus data is not copied into AYHEM-MEMORY or AYHEM_WEB by this change.
4. CI validates the schema and contract fixtures. These tests do not measure real-world detection accuracy.
5. Privacy controls apply across modules: minimize collection, redact personal data from diagnostics, keep secrets server-side, and never ingest user conversations into training/corpus datasets without a separate lawful basis and explicit consent where required.
6. Code execution, external side effects, deployments, and data mutations require explicit user authorization. Generating code is not permission to run it.

## Language and dialect policy

- Use ISO 639 for language identifiers and BCP 47 for locale tags.
- `en-GB` is the correct British English locale tag; `en-UK` is not the standard tag.
- A locale is not necessarily a dialect. Keep dialect names descriptive (for example `tunisian-arabic`) unless a recognized tag is available and verified.
- Support multilingual and code-switched messages with multiple segments or alternatives; do not force one language for every token.
- If confidence is low, answer in the clearest shared language or ask one targeted question. Do not ask the user to select a dialect when it is irrelevant.

## Delivery and acceptance

- Schema parses as valid JSON.
- Contract test passes in CI.
- Runtime adapter must be implemented separately against the actual conversation-engine interfaces.
- Real detector quality requires a representative, consented, licensed evaluation set and measured precision/recall by language and dialect.
- No production deployment or database migration is part of this PR.
