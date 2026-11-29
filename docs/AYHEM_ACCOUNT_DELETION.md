# AYHEM account deletion endpoint

## Status
This endpoint and its companion restrictive RLS migration are source code for review. They are not deployed and do not change production data.

## Request
- Edge Function name: `ayhem-delete-account`
- Method: `POST`
- Authentication: a valid Supabase user access token in `Authorization: Bearer <access-token>`
- JSON body must contain the exact confirmation phrase:
  `{"confirmation":"DELETE MY AYHEM ACCOUNT"}`

The phrase is an explicit, irreversible-action safeguard. The endpoint derives the user ID from Supabase Auth's verified `getUser(token)`; it never accepts a user ID from the request.

## Cleanup order
1. Deletes rows scoped to the verified owner from the AYHEM application tables.
2. Deletes the user's rate-limit row.
3. Recursively removes files beneath that user's prefix in the private `ayhem-private-library` bucket.
4. Deletes the Supabase Auth user last.

The cleanup is idempotent and retryable: if a stage fails, the Auth user is retained so the owner can authenticate and retry. The database, Storage, and Auth APIs do not share a transaction, so a failure can leave partial cleanup until a retry succeeds. Backups and provider retention schedules are outside this endpoint's immediate deletion scope and must be described separately in the privacy policy.

## Protection against still-valid JWTs
Supabase documents that deleting an Auth user does not immediately expire access JWTs already issued to that user. The companion migration creates a private, SECURITY DEFINER helper that checks whether `auth.uid()` still exists in `auth.users`, then adds restrictive RLS policies to every AYHEM table and to the AYHEM private Storage bucket. Thus a deleted identity is denied by the data policies even during the remaining JWT lifetime. The helper is read-only, pins an empty search path, and is executable only by authenticated users for policy evaluation. This migration must be applied before enabling the deletion endpoint.

## Required server secrets
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY` (or `SUPABASE_PUBLISHABLE_KEY`)
- `SUPABASE_SERVICE_ROLE_KEY`

The service-role key is read only inside the Edge Function and must never be added to browser code, Git, logs, or client responses. Deploy with JWT verification enabled.

## Production verification checklist
- Confirm all user-owned tables and Storage buckets in the live schema; update the fixed allowlist if the schema changes.
- Apply the restrictive RLS migration first, then verify a normal authenticated user still has access to their own data and cannot access another user's data.
- Test with a disposable account containing nested files and records in every listed table.
- After deletion, replay the disposable account's previously issued access token against every AYHEM table and the private Storage bucket; all requests must be denied.
- Verify that another account's rows and files remain untouched.
- Verify retry behavior by simulating a failure at each cleanup stage.
- Confirm backup and external processor retention behavior and reflect it accurately in the privacy policy.

No account is deleted by adding or deploying this code. A user must invoke the endpoint with their own valid session and explicit confirmation.
