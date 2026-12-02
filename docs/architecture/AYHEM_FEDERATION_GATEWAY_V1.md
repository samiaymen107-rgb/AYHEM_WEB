# AYHEM Federation Gateway v1

Status: deployed to the AYHEM Supabase project on 2026-12-02. Migration 202612020001_ayhem_federation_events_v1 is applied; Edge Function ayhem-federation is ACTIVE with JWT verification enabled.

## Scope
- Authenticated, user-scoped append-only memory event push and pull.
- Idempotent event IDs per user; same ID + same digest is acknowledged as duplicate.
- Same ID + different digest returns HTTP 409 and never overwrites the stored event.
- Cursor-based ordered pull.
- Batch limit 25; event payload limit 100 KB; pull limit 100.
- RLS is the authorization boundary. The Edge Function forwards the caller JWT and does not use a service-role key.
- CORS allows only the exact AYHEM GitHub Pages origin https://samiaymen107-rgb.github.io and the Android Capacitor WebView origin https://localhost. Additional exact origins may be supplied through AYHEM_FEDERATION_ALLOWED_ORIGINS. No wildcard is permitted.
- Android Capacitor uses https://localhost explicitly in capacitor.config.json. Requests without an Origin header (native transports) still require a valid user JWT.

## Client integration
- New cloud-memory records are copied into a per-user IndexedDB database and a durable outbox.
- Each account/device must explicitly enable federation sync once in Account settings.
- After opt-in, new records push immediately; the app also performs a rate-limited foreground push/pull when opened or refocused. The user can still request a manual sync.
- Pulled events are integrity-checked, schema-validated, and lineage-checked before append-only local import.
- Existing records are never overwritten. The cursor advances only after the full batch is validated and imported.
- The assistant retrieves both private cloud memory and validated local federated memory.
- No full chat transcript is synchronized. No background scheduler is enabled.

## Data safety
- No old cloud-memory rows or legacy IndexedDB/localStorage records were migrated. No legacy IndexedDB migration is included.
- The federation table was empty at initial deployment; no historical records were backfilled.
- Local federation databases are isolated by authenticated user ID.
- Confirmed account deletion revokes local federation consent and attempts to delete only that account's local federation database.
- Table grants: authenticated users have SELECT and INSERT; UPDATE and DELETE are denied. Anonymous users have no table privileges. RLS limits rows to auth.uid() = owner_id.

## Remaining release verification
- Complete a real two-device test using the user's authenticated account and explicit opt-in on both devices.
- Verify backup/restore and operational monitoring before enabling any background sync.
- Review remaining unrelated Supabase Auth/security-linter warnings separately; they are not caused by federation.
