import { getAyhemSession, getAyhemSupabaseClient } from "./ayhem-supabase-auth.js?v=20261129-signup1";
import {
  enableAyhemFederationSync,
  disableAyhemFederationSync,
  syncAyhemFederationNow,
  getAyhemFederationSyncStatus,
} from "./ayhem-federation-sync.js?v=20261202-federation1";

const enableButton = document.getElementById("ayhemFederationEnable");
const syncButton = document.getElementById("ayhemFederationNow");
const disableButton = document.getElementById("ayhemFederationDisable");
const status = document.getElementById("ayhemFederationStatus");
let foregroundSyncPromise = null;
let lastForegroundSyncAt = 0;

function show(message) {
  if (status) status.textContent = message;
}

async function runForegroundSync() {
  if (foregroundSyncPromise) return foregroundSyncPromise;
  if (Date.now() - lastForegroundSyncAt < 60_000) return null;
  foregroundSyncPromise = syncAyhemFederationNow()
    .then(result => {
      lastForegroundSyncAt = Date.now();
      return result;
    })
    .finally(() => { foregroundSyncPromise = null; });
  return foregroundSyncPromise;
}

async function refresh({ syncIfEnabled = true } = {}) {
  try {
    const session = await getAyhemSession();
    const authenticated = Boolean(session?.user?.id);
    for (const button of [enableButton, syncButton, disableButton]) {
      if (button) button.disabled = !authenticated;
    }
    if (!authenticated) {
      if (enableButton) enableButton.hidden = false;
      if (syncButton) syncButton.hidden = true;
      if (disableButton) disableButton.hidden = true;
      show("سجّل الدخول أولاً. لا تُرسل أحداث المزامنة دون موافقة صريحة.");
      return;
    }
    const current = await getAyhemFederationSyncStatus();
    if (enableButton) enableButton.hidden = current.enabled;
    if (syncButton) syncButton.hidden = !current.enabled;
    if (disableButton) disableButton.hidden = !current.enabled;
    if (current.enabled && syncIfEnabled) {
      show("المزامنة مفعّلة. جارٍ تحديث ذاكرة هذا الجهاز من حسابك...");
      try {
        const result = await runForegroundSync();
        if (result) {
          const after = await getAyhemFederationSyncStatus();
          show("تحديث تلقائي عند فتح التطبيق: أُرسل " + (result.pushed?.delivered || 0) +
            " حدث، واستُورد " + result.imported + " سجل. أحداث معلّقة: " + after.pendingCount + ".");
        } else {
          show("المزامنة مفعّلة لهذا الحساب على هذا الجهاز. أحداث معلّقة: " + current.pendingCount + ".");
        }
      } catch (error) {
        show("المزامنة مفعّلة لكن تعذر التحديث الآن. لم يُحذف أي سجل؛ أحداث معلّقة: " +
          current.pendingCount + ". " + (error?.message || ""));
      }
    } else {
      show(current.enabled
        ? "المزامنة مفعّلة لهذا الحساب على هذا الجهاز. أحداث معلّقة: " + current.pendingCount + ". لا توجد مزامنة خلفية."
        : "المزامنة بين تطبيقات AYHEM متوقفة. الذاكرة السحابية الأساسية تستمر وفق إعدادات الحساب.");
    }
  } catch (error) {
    show("تعذر فحص حالة المزامنة: " + (error?.message || "خطأ"));
  }
}

enableButton?.addEventListener("click", async () => {
  const accepted = globalThis.confirm?.(
    "تفعيل مزامنة AYHEM بين الأجهزة والتطبيقات؟ ستُرسل سجلات الذاكرة الجديدة التي ينشئها هذا الجهاز، ويمكن جلب أحداث الحساب الأخرى. لن تُرسل المحادثات كاملة، ولن تُنقل السجلات القديمة، ولن تعمل المزامنة في الخلفية. يمكنك إيقافها لاحقاً."
  );
  if (accepted !== true) return;
  enableButton.disabled = true;
  show("جارٍ تفعيل المزامنة وإرسال الأحداث المعلّقة...");
  try {
    const result = await enableAyhemFederationSync();
    lastForegroundSyncAt = Date.now();
    show("تم تفعيل المزامنة. أُرسل " + (result.pushed?.delivered || 0) +
      " حدث، واستُورد " + result.imported + " سجل، وتُرك " + result.duplicates +
      " سجل مطابقاً دون تكرار.");
  } catch (error) {
    show("تم حفظ موافقتك، لكن المزامنة لم تكتمل بعد. ستبقى السجلات المحلية محفوظة ويمكن إعادة المحاولة. " +
      (error?.message || ""));
  } finally {
    await refresh();
  }
});

syncButton?.addEventListener("click", async () => {
  syncButton.disabled = true;
  show("جارٍ إرسال الأحداث المعلّقة وجلب الأحداث الجديدة...");
  try {
    const result = await syncAyhemFederationNow();
    lastForegroundSyncAt = Date.now();
    show("اكتملت المزامنة: أُرسل " + (result.pushed?.delivered || 0) +
      " حدث، واستُورد " + result.imported + " سجل، وتُرك " + result.duplicates +
      " سجل مطابقاً دون تكرار." + (result.hasMore ? " توجد دفعة أخرى؛ أعد المزامنة لجلبها." : ""));
  } catch (error) {
    show("تعذرت المزامنة حالياً. لم يُحذف أي سجل، وستبقى الأحداث المعلّقة لإعادة المحاولة. " +
      (error?.message || ""));
  } finally {
    await refresh();
  }
});

disableButton?.addEventListener("click", async () => {
  const accepted = globalThis.confirm?.("إيقاف مزامنة federation على هذا الجهاز؟ لن تُحذف الذاكرة أو الأحداث المعلّقة.");
  if (accepted !== true) return;
  disableButton.disabled = true;
  try {
    await disableAyhemFederationSync();
    show("تم إيقاف إرسال وجلب أحداث federation على هذا الجهاز. بقيت الذاكرة والأحداث المعلّقة محفوظة.");
  } catch (error) {
    show("تعذر إيقاف المزامنة: " + (error?.message || "خطأ"));
  } finally {
    await refresh();
  }
});

try {
  await import("./public-config.js");
  const client = getAyhemSupabaseClient();
  client.auth.onAuthStateChange(() => { refresh(); });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refresh();
  });
  window.addEventListener("focus", () => refresh());
  await refresh();
} catch (error) {
  show("تعذر تهيئة مزامنة federation: " + (error?.message || "خطأ"));
}
