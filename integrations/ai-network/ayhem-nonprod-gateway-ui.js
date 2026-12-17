import { getAyhemSupabaseClient, getAyhemSession } from "../supabase/ayhem-supabase-auth.js?v=20261129-signup1";

const button = document.getElementById("memoryVercelGatewayBtn");
const status = document.getElementById("memoryStatus");
const output = document.getElementById("memoryOutput");

function showStatus(message) {
  if (status) status.textContent = message;
}

async function runPreviewGatewayTest() {
  if (!button || !output) return;
  button.disabled = true;
  output.textContent = "جارٍ التحقق من جلسة AYHEM ثم اختبار بوابة Vercel Preview...";
  try {
    const session = await getAyhemSession();
    if (!session?.access_token || !session?.user?.id) {
      throw new Error("authentication_required");
    }

    const traceId = `vercel-preview-e2e-${globalThis.crypto.randomUUID()}`;
    const appendResponse = await fetch("/api/preview/ayhem-gateway", {
      method: "POST",
      headers: {
        authorization: `Bearer ${session.access_token}`,
        "content-type": "application/json",
        "idempotency-key": `ayhem-vercel-${globalThis.crypto.randomUUID()}`,
        "x-trace-id": traceId
      },
      body: JSON.stringify({
        operation: "memory.append",
        payload: {
          record_type: "fact.synthetic",
          source: { kind: "system", reference: "ayhem:web:vercel-preview-e2e-v1" },
          payload: {
            evidence: [{
              class: "sourced",
              reference: "fixture:vercel-preview-e2e",
              statement: "Synthetic Vercel-to-Render integration evidence; contains no user memory."
            }],
            uncertainty: "synthetic-only"
          }
        }
      }),
      signal: AbortSignal.timeout(58000)
    });
    const appended = await appendResponse.json().catch(() => null);
    const recordId = appended?.record?.record_id;
    if (!appendResponse.ok || typeof recordId !== "string" || !recordId) {
      throw new Error(typeof appended?.code === "string" ? appended.code : "memory_append_failed");
    }

    const cognitionResponse = await fetch("/api/preview/ayhem-gateway", {
      method: "POST",
      headers: {
        authorization: `Bearer ${session.access_token}`,
        "content-type": "application/json",
        "idempotency-key": `ayhem-vercel-cognition-${globalThis.crypto.randomUUID()}`,
        "x-trace-id": traceId
      },
      body: JSON.stringify({
        operation: "cognition.assess-memory",
        payload: { record_ids: [recordId] }
      }),
      signal: AbortSignal.timeout(58000)
    });
    const cognition = await cognitionResponse.json().catch(() => null);
    if (!cognitionResponse.ok) {
      throw new Error(typeof cognition?.code === "string" ? cognition.code : "cognition_assessment_failed");
    }

    output.textContent = JSON.stringify({
      test: "AYHEM_VERCEL_RENDER_PREVIEW_E2E",
      result: "PASS",
      path: "Vercel Preview → authenticated proxy → Render WEB BFF → LINK → MEMORY/COGNITION → Neon",
      memory_status: appendResponse.status,
      cognition_status: cognitionResponse.status,
      synthetic_record_id: recordId,
      evidence_basis: cognition?.assessment?.evidence_basis ?? "not_returned",
      trace_id: traceId,
      note: "سجل اصطناعي مستقل في قاعدة اختبار Neon. لم تُرسل محادثة المستخدم أو ذاكرته الخاصة، ولم تُمس بيانات الإنتاج."
    }, null, 2);
    showStatus("نجح اختبار الربط الحي عبر Vercel وRender باستخدام سجل اصطناعي فقط.");
  } catch (error) {
    const code = typeof error?.message === "string" && /^[A-Za-z0-9_.:-]{1,100}$/.test(error.message)
      ? error.message : "gateway_test_failed";
    output.textContent = "لم يكتمل اختبار بوابة Vercel Preview. رمز التشخيص: " + code;
    showStatus("تعذر إكمال اختبار بوابة Vercel Preview. لم تُجرَ أي عملية على ذاكرة المستخدم الخاصة.");
  } finally {
    button.disabled = false;
  }
}

button?.addEventListener("click", runPreviewGatewayTest);

try {
  const client = getAyhemSupabaseClient();
  const update = session => {
    if (button) button.disabled = !session?.user;
  };
  client.auth.onAuthStateChange((_event, session) => update(session));
  getAyhemSession().then(update).catch(() => update(null));
} catch {
  if (button) button.disabled = true;
}
