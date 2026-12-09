# Security Policy

## Reporting a vulnerability
Please do not publish exploit details, credentials, personal data, or an unpatched vulnerability in a public issue.

Report suspected vulnerabilities privately to **samiaymen107@gmail.com** with:
- A concise description and affected component.
- Reproduction steps that do not access another person's data.
- Potential impact and any safe evidence.

Do not include passwords, access tokens, API keys, OTPs, or other secrets in the report. The maintainer will acknowledge and assess reports as soon as reasonably possible.

## Scope and monitoring limits
The repository's automated CodeQL workflow checks supported source code for selected vulnerability patterns. Dependabot configuration checks supported dependency ecosystems. These checks do not detect every attack, compromised account, runtime abuse, or infrastructure incident. Supabase Auth and platform logs must also be reviewed; absence of an alert is not proof that no attack occurred.
