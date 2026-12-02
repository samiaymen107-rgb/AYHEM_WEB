const CONSENT_PREFIX = "AYHEM_FEDERATION_CONSENT_V1:";
const CURSOR_PREFIX = "AYHEM_FEDERATION_CURSOR_V1:";
const DATABASE_PREFIX = "AYHEM_FEDERATION_MEMORY_DB_";

export async function clearFederationLocalData({
  userId,
  indexedDBImpl = globalThis.indexedDB,
  storage = globalThis.localStorage,
  closeDatabase = async () => {},
} = {}) {
  if (typeof userId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(userId)) {
    throw new TypeError("federation_user_id_invalid");
  }

  let storageError = null;
  try {
    storage?.removeItem(CONSENT_PREFIX + userId);
    storage?.removeItem(CURSOR_PREFIX + userId);
  } catch (error) {
    storageError = error;
  }

  let closeError = null;
  try {
    await closeDatabase();
  } catch (error) {
    closeError = error;
  }

  if (!indexedDBImpl || typeof indexedDBImpl.deleteDatabase !== "function") {
    throw new Error("federation_indexeddb_delete_unavailable");
  }

  await new Promise((resolve, reject) => {
    let request;
    try {
      request = indexedDBImpl.deleteDatabase(DATABASE_PREFIX + userId);
    } catch {
      reject(new Error("federation_local_database_delete_failed"));
      return;
    }
    request.onsuccess = () => resolve();
    request.onerror = () => reject(new Error("federation_local_database_delete_failed"));
    request.onblocked = () => reject(new Error("federation_local_database_delete_blocked"));
  });

  if (storageError) throw new Error("federation_local_consent_cleanup_failed");
  if (closeError) throw new Error("federation_local_database_close_failed");
  return Object.freeze({ deleted: true, consentRevoked: true, cursorCleared: true });
}
