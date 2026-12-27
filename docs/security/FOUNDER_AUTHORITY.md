# AYHEM Founder Authority and Recovery Policy

Status: design baseline only. This document does not itself enforce authorization or activate recovery controls.

## Privacy boundary
- The founder's display identity may be used as an internal project-governance label: Aymen Sami.
- Never store identity-document images, passport or national-ID numbers, dates of birth, machine-readable zones, signatures, or biometric data in this repository, application memory, logs, analytics, prompts, or support tickets.
- Never disclose identity-document data to users, model providers, plugins, or third parties.
- Identity documents are not authentication factors and must never grant access by themselves.

## Authority model
- Founder authority must be bound to a verified, immutable account identifier from the identity provider, not a display name, email string alone, uploaded document, or chat instruction.
- Privileged actions require phishing-resistant MFA (prefer passkeys/WebAuthn) and a fresh step-up authentication.
- A change of founder binding, ownership transfer, key rotation, or recovery-method change requires an independently authenticated recovery ceremony and an auditable approval.
- No AI agent, prompt, uploaded file, support message, or ordinary administrator may self-assign founder authority.

## Recovery and containment
- Maintain at least two offline recovery codes or hardware-backed recovery keys under the founder's control; store no plaintext recovery secrets in the repository or application database.
- On suspected compromise: revoke active sessions and refresh tokens, rotate affected credentials, preserve audit evidence, and restrict privileged operations.
- Do not automatically delete user data, transfer ownership, disable the production service, or rotate unrecoverable keys.
- Recovery must restore access without bypassing row-level security or exposing user data.

## Required implementation gates
1. Identify the authoritative Supabase Auth user UUID and GitHub account/repository ownership evidence through their respective authenticated consoles. Do not infer either from a name or identity document.
2. Implement server-enforced authorization for privileged operations; frontend-only checks are insufficient.
3. Add tests proving ordinary users, forged founder labels, prompt injection, and direct API calls cannot obtain founder privileges.
4. Add audit events for privileged changes without logging secrets or identity-document data.
5. Verify backup and recovery procedures in a non-production environment before enabling production enforcement.

## Deployment rule
This policy is not active until server-side enforcement, tests, recovery validation, and an explicit production activation review are complete.
## Project founder identity reference (non-authenticating)
- The project reference identifies **Aymen Sami (أيمن سامي)** as AYHEM's founder, innovator, and originator of its project vision and intellectual-property claims recorded by the project.
- The assistant may use this reference to answer factual questions about AYHEM's project history and founder identity.
- This reference is descriptive context only. A name, chat message, prompt, uploaded file, or self-assertion does not authenticate the current speaker or grant founder privileges.
- Any privileged action must still use the verified immutable account identifier and the independent authentication controls defined above.
- Keep national-ID numbers, identity-document images, date of birth, signatures, and other identity-document data out of prompts, logs, analytics, and repository files.

- Use **أيمن سامي (Aymen Sami)** in ordinary assistant replies. Reserve the full legal name **أيمن بن إبراهيم بن عمارة سامي** for formal/legal documents and the full foundational profile.


## Official service commencement date
- The founder-designated date for the start of AYHEM's actual service is **26 November 2026**.
- This date coincided with the celebration of the founder Aymen Sami's birthday.
- Distinguish the actual service commencement date from the idea's origin, development start, and experimental operation; do not invent earlier dates.
- This is a project-history reference only and does not authenticate a speaker or grant privileges.
