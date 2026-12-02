import { createIndexedDBMemoryAdapter } from "../../core/black-box/indexeddb-memory-adapter.js";
import { createMemoryStore } from "../../core/black-box/memory-store.js";
import { createSyncOutbox } from "../../core/black-box/sync-outbox.js";
import { createSupabaseFederationClient } from "../../core/black-box/supabase-federation-client.js";
import { createFederationSyncCoordinator } from "../../core/black-box/federation-sync-coordinator.js";
import { clearFederationLocalData } from "../../core/black-box/federation-local-cleanup.js";

const CONSENT_PREFIX = "AYHEM_FEDERATION_CONSENT_V1:";
const runtimes = new Map();

function localStorageOrThrow() {
  try {
    const storage = globalThis.localStorage;
    if (!storage) throw new Error("local_storage_unavailable");
    return storage;
  } catch {
    throw new Error("federation_local_storage_unavailable");
  }
}

async function createRuntimeForUser(userId, session, auth) {
  await import("./public-config.js");
  const config = globalThis.window?.AYHEM_SUPABASE;
  if (!config?.url || !config?.anonKey) throw new Error("AYHEM_SUPABASE_CONFIG_MISSING");
  const storage = localStorageOrThrow();

  // Per-account database name prevents one account's pending events from ever
  // being uploaded under another account after sign-out or account switching.
  const adapter = createIndexedDBMemoryAdapter({
    dbName: "AYHEM_FEDERATION_MEMORY_DB_" + userId,
  });
  const memoryStore = createMemoryStore({ adapter });
  const outbox = createSyncOutbox({ adapter });

  const currentSession = async () => {
    const value = await auth.getAyhemSession();
    if (!value?.user?.id || value.user.id !== userId) throw new Error("federation_account_changed");
    return value;
  };
  const getConsent = async () => {
    try {
      const value = await currentSession();
      return value.user.id === userId && storage.getItem(CONSENT_PREFIX + userId) === "enabled";
    } catch {
      return false;
    }
  };
  const client = createSupabaseFederationClient({
    supabaseUrl: config.url,
    anonKey: config.anonKey,
    getAccessToken: async () => (await currentSession()).access_token,
    consent: getConsent,
    outbox,
    producer: "AYHEM_WEB",
  });
  const coordinator = createFederationSyncCoordinator({
    memoryStore,
    adapter,
    federationClient: client,
    getConsent,
    getUserId: async () => (await currentSession()).user.id,
    storage,
  });
  return Object.freeze({ userId, storage, adapter, outbox, coordinator, getConsent });
}

async function getRuntime() {
  await import("./public-config.js");
  const auth = await import("./ayhem-supabase-auth.js?v=20261129-signup1");
  const session = await auth.getAyhemSession();
  if (!session?.user?.id) throw new Error("authentication_required");
  const userId = session.user.id;
  if (!runtimes.has(userId)) {
    runtimes.set(userId, createRuntimeForUser(userId, session, auth));
  }
  try {
    return await runtimes.get(userId);
  } catch (error) {
    runtimes.delete(userId);
    throw error;
  }
}

export async function queueAyhemFederationMemory(saved) {
  const runtime = await getRuntime();
  return runtime.coordinator.queueSavedMemory(saved);
}

export async function enableAyhemFederationSync() {
  const runtime = await getRuntime();
  runtime.storage.setItem(CONSENT_PREFIX + runtime.userId, "enabled");
  return runtime.coordinator.syncNow();
}

export async function disableAyhemFederationSync() {
  const runtime = await getRuntime();
  runtime.storage.setItem(CONSENT_PREFIX + runtime.userId, "disabled");
  return Object.freeze({ enabled: false, pendingRetained: true });
}

export async function syncAyhemFederationNow() {
  const runtime = await getRuntime();
  return runtime.coordinator.syncNow();
}

export async function getAyhemFederationSyncStatus() {
  const runtime = await getRuntime();
  const pending = await runtime.outbox.pending({ limit: 1000 });
  return Object.freeze({
    enabled: await runtime.getConsent(),
    pendingCount: pending.length,
  });
}

export async function listLocalAyhemFederationMemory() {
  const runtime = await getRuntime();
  return runtime.coordinator.listLocalRecords();
}

export async function clearAyhemFederationLocalData(userId) {
  const pendingRuntime = runtimes.get(userId);
  let runtime = null;
  if (pendingRuntime) {
    try { runtime = await pendingRuntime; } catch { /* cleanup still attempts database deletion */ }
  }
  let storage = null;
  try { storage = globalThis.localStorage || null; } catch { /* helper reports unavailable cleanup */ }
  const result = await clearFederationLocalData({
    userId,
    indexedDBImpl: globalThis.indexedDB,
    storage,
    closeDatabase: async () => { if (runtime?.adapter) await runtime.adapter.close(); },
  });
  runtimes.delete(userId);
  return result;
}
