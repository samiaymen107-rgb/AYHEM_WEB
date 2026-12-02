import test from "node:test";
import assert from "node:assert/strict";
import { clearFederationLocalData } from "../federation-local-cleanup.js";

function makeStorage(initial = []) {
  const values = new Map(initial);
  return {
    values,
    removeItem(key) { values.delete(key); },
  };
}

test("account cleanup revokes consent, clears cursor, closes and deletes only that user's database", async () => {
  const userId = "user-123";
  const storage = makeStorage([
    ["AYHEM_FEDERATION_CONSENT_V1:user-123", "enabled"],
    ["AYHEM_FEDERATION_CURSOR_V1:user-123", "cursor"],
    ["AYHEM_FEDERATION_CONSENT_V1:other-user", "enabled"],
  ]);
  let closed = false;
  let deletedName = "";
  const indexedDBImpl = {
    deleteDatabase(name) {
      deletedName = name;
      const request = {};
      queueMicrotask(() => request.onsuccess?.());
      return request;
    },
  };
  const result = await clearFederationLocalData({
    userId, storage, indexedDBImpl,
    closeDatabase: async () => { closed = true; },
  });
  assert.deepEqual(result, { deleted: true, consentRevoked: true, cursorCleared: true });
  assert.equal(closed, true);
  assert.equal(deletedName, "AYHEM_FEDERATION_MEMORY_DB_user-123");
  assert.equal(storage.values.has("AYHEM_FEDERATION_CONSENT_V1:user-123"), false);
  assert.equal(storage.values.has("AYHEM_FEDERATION_CURSOR_V1:user-123"), false);
  assert.equal(storage.values.get("AYHEM_FEDERATION_CONSENT_V1:other-user"), "enabled");
});

test("blocked local database deletion fails visibly after revoking sync consent", async () => {
  const storage = makeStorage([["AYHEM_FEDERATION_CONSENT_V1:user-123", "enabled"]]);
  const indexedDBImpl = {
    deleteDatabase() {
      const request = {};
      queueMicrotask(() => request.onblocked?.());
      return request;
    },
  };
  await assert.rejects(
    clearFederationLocalData({ userId: "user-123", storage, indexedDBImpl }),
    /federation_local_database_delete_blocked/,
  );
  assert.equal(storage.values.has("AYHEM_FEDERATION_CONSENT_V1:user-123"), false);
});

test("rejects invalid account identifiers before touching local data", async () => {
  const storage = makeStorage([["AYHEM_FEDERATION_CONSENT_V1:bad/id", "enabled"]]);
  await assert.rejects(
    clearFederationLocalData({ userId: "bad/id", storage, indexedDBImpl: { deleteDatabase() {} } }),
    /federation_user_id_invalid/,
  );
  assert.equal(storage.values.has("AYHEM_FEDERATION_CONSENT_V1:bad/id"), true);
});
