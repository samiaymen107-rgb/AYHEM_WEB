# AYHEM Cloudflare credential exposure

A legacy standalone prototype, `ai_gateway_aymen.html`, contained a Cloudflare API token in browser JavaScript. The prototype is removed from the current source tree because browser code is public.

## Required incident response

1. Revoke the exposed Cloudflare API token in the Cloudflare dashboard immediately.
2. Review Cloudflare audit logs and Workers AI usage from the token's exposure window.
3. Create a replacement token with the minimum required permissions only if a legacy workflow still needs it. Prefer the existing AYHEM Worker Secret binding and never place credentials in browser code.
4. Removing the file from the current branch does not erase the token from Git history. Revocation is mandatory; history rewriting is a separate coordinated operation.
5. Do not paste either the old or replacement token into chat, GitHub issues, source files, or commits.

No credential value is recorded in this report.
