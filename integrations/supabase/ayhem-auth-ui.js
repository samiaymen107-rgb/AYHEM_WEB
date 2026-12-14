import "./public-config.js";
import { getAyhemSupabaseClient, signInAyhem, signUpAyhem, signOutAyhem, getAyhemSession } from "./ayhem-supabase-auth.js?v=20261129-signup1";
import { assertPasswordNotPwned } from "./pwned-passwords.js?v=20261214-hibp1";
import { initializeAyhemCaptcha, getAyhemCaptchaToken, resetAyhemCaptcha } from "./ayhem-turnstile.js?v=20261214-turnstile1";

const byId = id => document.getElementById(id);
const status = byId("authStatus");
const form = byId("authForm");
const signOut = byId("authSignOut");
const recoveryForm = byId("authRecoveryForm");
const forgotButton = byId("authForgotPassword");
const toggleModeButton = byId("authToggleMode");
const signupConfirmWrap = byId("authSignupConfirmWrap");
let recoveryMode = false;
let signupMode = false;
const RECOVERY_REQUEST_COOLDOWN_MS = 30 * 60 * 1000;
const RECOVERY_REQUEST_STORAGE_PREFIX = "ayhem_auth_recovery_last_attempt_";
let recoveryRequestInFlight = false;

function getRecoveryStorageKey(email) {
  let hash = 2166136261;
  for (const char of email.trim().toLocaleLowerCase()) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  }
  return RECOVERY_REQUEST_STORAGE_PREFIX + (hash >>> 0).toString(16);
}

function getRecoveryCooldownRemaining(email, now = Date.now()) {
  try {
    const key = getRecoveryStorageKey(email);
    const timestamp = Number(window.localStorage.getItem(key));
    if (!Number.isFinite(timestamp) || timestamp <= 0 || timestamp > now) {
      window.localStorage.removeItem(key);
      return 0;
    }
    const remaining = timestamp + RECOVERY_REQUEST_COOLDOWN_MS - now;
    if (remaining <= 0) {
      window.localStorage.removeItem(key);
      return 0;
    }
    return remaining;
  } catch {
    return 0;
  }
}

function setRecoveryAttemptTimestamp(email, timestamp) {
  try {
    window.localStorage.setItem(getRecoveryStorageKey(email), String(timestamp));
  } catch {
    // The in-flight guard still prevents duplicate requests in this page.
  }
}

function clearRecoveryAttemptTimestamp(email, timestamp) {
  try {
    const key = getRecoveryStorageKey(email);
    if (window.localStorage.getItem(key) === String(timestamp)) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Storage may be unavailable in restricted browser contexts.
  }
}

function showStatus(message) {
  if (status) status.textContent = message;
}

function renderSession(session) {
  const signedIn = Boolean(session?.user);
  if (form) form.hidden = signedIn || recoveryMode;
  const captchaContainer = byId("ayhemTurnstile");
  if (captchaContainer) captchaContainer.hidden = signedIn || recoveryMode;
  if (recoveryForm) recoveryForm.hidden = !recoveryMode;
  if (signupConfirmWrap) signupConfirmWrap.hidden = !signupMode;
  if (forgotButton) forgotButton.hidden = signupMode;
  if (toggleModeButton) toggleModeButton.hidden = signedIn || recoveryMode;
  if (signOut) signOut.hidden = !signedIn || recoveryMode;
  window.dispatchEvent(new CustomEvent("ayhem:auth-session", {
    detail: { authenticated: signedIn }
  }));
  if (!recoveryMode) showStatus(signedIn
    ? "متصل بحساب AYHEM: " + (session.user.email || "مستخدم موثّق")
    : "يرجى تسجيل الدخول بحسابك الحالي.");
}

async function initializeAuth() {
  try {
    await initializeAyhemCaptcha().catch(() => { showStatus("تعذر تحميل اختبار الحماية الآلية. لا يمكن تنفيذ عمليات الحساب دون إكماله."); });
    const client = getAyhemSupabaseClient();
    client.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        recoveryMode = true;
        if (form) form.hidden = true;
        if (recoveryForm) recoveryForm.hidden = false;
        if (signOut) signOut.hidden = true;
        showStatus("تم التحقق من رابط الاستعادة. أدخل كلمة مرور جديدة.");
        return;
      }
      renderSession(session);
    });
    renderSession(await getAyhemSession());
  } catch (error) {
    showStatus("تعذر تهيئة تسجيل الدخول: " + (error?.message || "خطأ غير معروف"));
  }
}

toggleModeButton?.addEventListener("click", () => {
  signupMode = !signupMode;
  if (byId("authPassword")) byId("authPassword").setAttribute("autocomplete", signupMode ? "new-password" : "current-password");
  if (signupConfirmWrap) signupConfirmWrap.hidden = !signupMode;
  if (forgotButton) forgotButton.hidden = signupMode;
  if (toggleModeButton) toggleModeButton.textContent = signupMode ? "لدي حساب بالفعل — تسجيل الدخول" : "إنشاء حساب جديد";
  const submit = byId("authSubmit");
  if (submit) submit.textContent = signupMode ? "إنشاء الحساب" : "تسجيل الدخول";
  if (byId("authSignupConfirmPassword")) {
    byId("authSignupConfirmPassword").required = signupMode;
    byId("authSignupConfirmPassword").value = "";
  }
  showStatus(signupMode
    ? "أدخل بريدك الإلكتروني وكلمة مرور من 8 أحرف على الأقل لإنشاء حساب جديد."
    : "يمكنك تسجيل الدخول بحساب AYHEM الحالي.");
});

form?.addEventListener("submit", async event => {
  event.preventDefault();
  const email = byId("authEmail")?.value || "";
  const password = byId("authPassword")?.value || "";
  const submit = byId("authSubmit");
  if (signupMode) {
    const confirmation = byId("authSignupConfirmPassword")?.value || "";
    if (password.length < 8) {
      showStatus("كلمة المرور يجب أن تتكون من 8 أحرف على الأقل.");
      return;
    }
    if (password !== confirmation) {
      showStatus("تأكيد كلمة المرور غير مطابق.");
      return;
    }
  }
  if (submit) submit.disabled = true;
  showStatus(signupMode ? "جارٍ إنشاء حساب AYHEM..." : "جارٍ التحقق من بيانات الدخول...");
  try {
    let captchaToken = null;
    if (signupMode) {
      showStatus("جارٍ فحص كلمة المرور مقابل قاعدة كلمات المرور المسرّبة...");
      await assertPasswordNotPwned(password);
      captchaToken = await getAyhemCaptchaToken();
      showStatus("كلمة المرور اجتازت الفحص. جارٍ إنشاء الحساب...");
      const data = await signUpAyhem(email, password, captchaToken);
      if (byId("authPassword")) byId("authPassword").value = "";
      if (byId("authSignupConfirmPassword")) byId("authSignupConfirmPassword").value = "";
      if (data.session) {
        signupMode = false;
        renderSession(data.session);
        showStatus("تم إنشاء حساب AYHEM وتسجيل الدخول بنجاح.");
      } else {
        // Email confirmation is pending: return the form to login mode before the user follows the email link.
        signupMode = false;
        if (signupConfirmWrap) signupConfirmWrap.hidden = true;
        if (forgotButton) forgotButton.hidden = false;
        if (toggleModeButton) toggleModeButton.textContent = "إنشاء حساب جديد";
        if (submit) submit.textContent = "تسجيل الدخول";
        if (byId("authPassword")) byId("authPassword").setAttribute("autocomplete", "current-password");
        showStatus("تم إرسال طلب إنشاء الحساب. افحص بريدك الإلكتروني واضغط رابط التأكيد، ثم سجّل الدخول من هنا. إذا لم تجد الرسالة فتحقق من البريد غير المرغوب فيه.");
      }
    } else {
      captchaToken = await getAyhemCaptchaToken();
      await signInAyhem(email, password, captchaToken);
      if (byId("authPassword")) byId("authPassword").value = "";
    }
  } catch (error) {
    const message = error?.message === "PASSWORD_FOUND_IN_BREACH"
      ? "كلمة المرور ظهرت في تسريبات معروفة. اختر كلمة مرور مختلفة تماماً."
      : error?.message === "PASSWORD_CHECK_UNAVAILABLE"
        ? "تعذر الاتصال بخدمة فحص التسريبات. لم نكمل العملية؛ حاول لاحقاً."
        : error?.message === "CAPTCHA_REQUIRED"
          ? "أكمل اختبار التحقق من أنك مستخدم حقيقي ثم أعد المحاولة."
          : error?.message === "CAPTCHA_UNAVAILABLE"
            ? "خدمة التحقق الأمني غير متاحة حالياً. لم نكمل العملية."
            : (error?.message || "تحقق من البيانات وحاول مجدداً.");
    showStatus((signupMode ? "تعذر إنشاء الحساب: " : "فشل تسجيل الدخول: ") + message);
  } finally {
    resetAyhemCaptcha();
    if (submit) submit.disabled = false;
  }
});

forgotButton?.addEventListener("click", async () => {
  if (recoveryRequestInFlight) return;
  const email = byId("authEmail")?.value?.trim() || "";
  if (!email) {
    showStatus("أدخل بريدك الإلكتروني أولاً، ثم اضغط نسيت كلمة المرور.");
    byId("authEmail")?.focus();
    return;
  }

  const remaining = getRecoveryCooldownRemaining(email);
  if (remaining > 0) {
    showStatus("تم إرسال طلب استعادة حديثاً. انتظر نحو " + Math.ceil(remaining / 60000) + " دقيقة قبل طلب رسالة أخرى.");
    return;
  }

  recoveryRequestInFlight = true;
  forgotButton.disabled = true;
  const attemptTimestamp = Date.now();
  setRecoveryAttemptTimestamp(email, attemptTimestamp);
  showStatus("جارٍ إرسال طلب استعادة كلمة المرور...");
  try {
    const client = getAyhemSupabaseClient();
    const redirectTo = "https://samiaymen107-rgb.github.io/AYHEM_WEB/";
    const captchaToken = await getAyhemCaptchaToken();
    const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo, ...(captchaToken ? { captchaToken } : {}) });
    if (error) throw error;
    showStatus("إذا كان البريد مرتبطاً بحساب في AYHEM، فستصلك رسالة استعادة. تحقق من الوارد والرسائل غير المرغوب فيها. لتجنب حظر البريد، لا تطلب رسالة أخرى قبل مرور 30 دقيقة.");
  } catch (error) {
    const rateLimited = error?.status === 429 ||
      /rate.?limit|over_email_send_rate_limit/i.test(String(error?.code || "") + " " + String(error?.message || ""));
    if (!rateLimited) clearRecoveryAttemptTimestamp(email, attemptTimestamp);
    const message = error?.message === "CAPTCHA_REQUIRED" ? "أكمل اختبار التحقق الأمني ثم أعد المحاولة." : error?.message === "CAPTCHA_UNAVAILABLE" ? "خدمة التحقق الأمني غير متاحة حالياً." : (error?.message || "خطأ غير معروف");
    showStatus("تعذر إرسال طلب الاستعادة: " + message);
  } finally {
    resetAyhemCaptcha();
    recoveryRequestInFlight = false;
    forgotButton.disabled = false;
  }
});

recoveryForm?.addEventListener("submit", async event => {
  event.preventDefault();
  const password = byId("authNewPassword")?.value || "";
  const confirmation = byId("authConfirmPassword")?.value || "";
  const submit = byId("authRecoverySubmit");
  if (password.length < 8) {
    showStatus("كلمة المرور الجديدة يجب أن تتكون من 8 أحرف على الأقل.");
    return;
  }
  if (password !== confirmation) {
    showStatus("تأكيد كلمة المرور غير مطابق.");
    return;
  }
  if (submit) submit.disabled = true;
  showStatus("جارٍ تحديث كلمة المرور...");
  try {
    showStatus("جارٍ فحص كلمة المرور الجديدة مقابل قاعدة كلمات المرور المسرّبة...");
    await assertPasswordNotPwned(password);
    showStatus("كلمة المرور اجتازت الفحص. جارٍ تحديث كلمة المرور...");
    const client = getAyhemSupabaseClient();
    const { error } = await client.auth.updateUser({ password });
    if (error) throw error;

    recoveryMode = false;
    recoveryForm.reset();
    try {
      await signOutAyhem();
      renderSession(null);
      showStatus("تم تحديث كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.");
    } catch (signOutError) {
      const session = await getAyhemSession().catch(() => null);
      renderSession(session);
      showStatus("تم تحديث كلمة المرور بنجاح، لكن تعذر إنهاء الجلسة تلقائياً. سجّل الخروج يدوياً قبل إعادة الدخول.");
    }
  } catch (error) {
    const message = error?.message === "PASSWORD_FOUND_IN_BREACH"
      ? "كلمة المرور ظهرت في تسريبات معروفة. اختر كلمة مرور مختلفة تماماً."
      : error?.message === "PASSWORD_CHECK_UNAVAILABLE"
        ? "تعذر الاتصال بخدمة فحص التسريبات. لم نحدّث كلمة المرور؛ حاول لاحقاً."
        : (error?.message || "قد يكون رابط الاستعادة منتهياً أو غير صالح.");
    showStatus("تعذر تحديث كلمة المرور: " + message);
  } finally {
    if (submit) submit.disabled = false;
  }
});

signOut?.addEventListener("click", async () => {
  signOut.disabled = true;
  try {
    await signOutAyhem();
  } catch (error) {
    showStatus("تعذر تسجيل الخروج: " + (error?.message || "خطأ غير معروف"));
  } finally {
    signOut.disabled = false;
  }
});

initializeAuth();
