import { getAyhemSupabaseClient } from "./ayhem-supabase-auth.js?v=20261129-signup1";
import { clearAyhemFederationLocalData } from "./ayhem-federation-sync.js?v=20261202-federation1";

const section = document.getElementById("accountDeletionSection");
const form = document.getElementById("accountDeletionForm");
const phraseInput = document.getElementById("accountDeletionPhrase");
const submit = document.getElementById("accountDeletionSubmit");
const status = document.getElementById("accountDeletionStatus");
const REQUIRED_PHRASE = "DELETE MY AYHEM ACCOUNT";

function setStatus(message) {
  if (status) status.textContent = message;
}

async function syncVisibility() {
  try {
    const { data, error } = await getAyhemSupabaseClient().auth.getSession();
    if (error) throw error;
    if (section) section.hidden = !data.session?.user;
  } catch {
    if (section) section.hidden = true;
  }
}

window.addEventListener("ayhem:auth-session", syncVisibility);
syncVisibility();

form?.addEventListener("submit", async event => {
  event.preventDefault();
  if (phraseInput?.value !== REQUIRED_PHRASE) {
    setStatus("عبارة التأكيد غير مطابقة. لم يُرسل أي طلب حذف.");
    return;
  }
  if (!window.confirm("هذا الإجراء نهائي ويحذف حسابك وبيانات AYHEM وملفات مكتبتك الخاصة. هل تريد المتابعة؟")) {
    setStatus("تم إلغاء العملية. لم يُرسل أي طلب حذف.");
    return;
  }

  if (submit) submit.disabled = true;
  setStatus("جارٍ التحقق من الجلسة وتنفيذ طلب الحذف...");
  try {
    const client = getAyhemSupabaseClient();
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    if (!sessionData.session?.access_token) throw new Error("يجب تسجيل الدخول مجدداً قبل طلب الحذف.");

    const { data, error } = await client.functions.invoke("ayhem-delete-account", {
      body: { confirmation: REQUIRED_PHRASE },
    });
    if (error) throw error;
    if (data?.ok !== true || data?.account_deleted !== true) {
      throw new Error("لم يؤكد الخادم اكتمال حذف الحساب. تواصل مع الدعم قبل إعادة المحاولة.");
    }

    const deletedUserId = sessionData.session.user.id;
    let federationLocalCleanup = true;
    try {
      await clearAyhemFederationLocalData(deletedUserId);
    } catch {
      federationLocalCleanup = false;
    }
    setStatus("تم حذف الحساب وبيانات AYHEM السحابية. جارٍ إنهاء الجلسة المحلية...");
    await client.auth.signOut({ scope: "local" }).catch(() => {});
    if (section) section.hidden = true;
    form.reset();
    window.dispatchEvent(new CustomEvent("ayhem:auth-session", { detail: { authenticated: false } }));
    setStatus(federationLocalCleanup
      ? "اكتمل حذف الحساب والبيانات السحابية ونسخة مزامنة federation المحلية لهذا الحساب."
      : "حُذف الحساب سحابياً، لكن تعذّر تأكيد تنظيف نسخة federation المحلية. أُوقفت موافقة المزامنة؛ قد تبقى نسخة محلية على هذا الجهاز.");
  } catch (error) {
    setStatus("تعذر إكمال الحذف: " + (error?.message || "خطأ غير معروف") + " إذا كان الحذف قد بدأ، أعد المحاولة بعد التحقق من حالة الحساب أو تواصل مع الدعم.");
  } finally {
    if (submit) submit.disabled = false;
  }
});
