# AYHEM Federation Gateway v1

Status: implementation candidate in review. The database migration and Edge Function are not deployed by this change.

## Scope
- Authenticated, user-scoped append-only memory event push and pull.
- Idempotent event IDs per user; same ID + same digest is acknowledged as duplicate.
- Same ID + different digest returns HTTP 409 and never overwrites the stored event.
- Cursor-based ordered pull.
- Batch limit 25; event payload limit 100 KB; pull limit 100.
- RLS is the authorization boundary. The Edge Function forwards the caller JWT and does not use a service-role key.
- CORS uses the explicit `AYHEM_FEDERATION_ALLOWED_ORIGINS` comma-separated environment variable. Requests without an Origin header (native clients) still require a valid user JWT.

## Deploy prerequisites
1. Review and apply `supabase/migrations/202612020001_ayhem_federation_events.sql`.
2. Deploy `supabase/functions/ayhem-federation/index.ts` with JWT verification enabled.
3. Configure `AYHEM_FEDERATION_ALLOWED_ORIGINS` to the exact trusted web origins. Do not use a wildcard.
4. Configure the web/mobile client to call the gateway only after the user has enabled sync. No legacy IndexedDB migration is included.

## API
POST `/functions/v1/ayhem-federation`

Push:
```json
{"action":"push","events":[{"specversion":"1.0","id":"stable-event-id-0001","type":"org.ayhem.memory.record.appended.v1","source":"AYHEM_WEB","time":"2026-12-02T00:00:00.000Z","subject":"memory-record-id","datacontenttype":"application/json","dataschema":"https://ayhem.local/schemas/memory-record.v1.schema.json","traceid":"trace-id-000000001","data":{"schema_version":"1.0.0","record_id":"memory-record-id","record_type":"fact","created_at":"2026-12-02T00:00:00.000Z","source":{"kind":"user_input","reference":"chat"},"payload":{"content":"example","status":"confirmed","confidence":1,"tags":[]},"integrity":{"algorithm":"sha-256","digest":"computed-by-adapter"}}}]}
```

Pull:
```json
{"action":"pull","limit":50,"cursor":null}
```

The function requires `Authorization: Bearer <Supabase user access token>` and a valid Supabase API key in the `apikey` header. It never accepts a user ID from the client as an ownership selector.

## Release gates still required
- Add the reviewed client transport to the durable outbox with explicit opt-in, retry and cursor persistence.
- Run integration tests for cross-user isolation, duplicate replay, digest conflict, cursor resume, offline retry and concurrent devices.
- Configure the exact production CORS origins.
- Verify backup/restore and operational monitoring before enabling background sync.
