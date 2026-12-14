import test from "node:test";
import assert from "node:assert/strict";
import { buildRelevantMemoryContext, mountAyhemAIUI, parseAyhemExplicitMemorySave, parseAyhemConfirmPreviousFactSave, parseAyhemExplicitProjectSummarySave, parseAyhemAutomaticCorrection, shouldAutoSaveAyhemMemory, cleanAyhemReply, getAyhemLocalGreeting } from "./ayhem-ai-ui.js";

function fakeDocument() {
  const elements = Object.fromEntries(
    ["aiConnectionStatus", "aiPrompt", "aiSendBtn", "aiOutput"].map(id => [
      id,
      { id, value: "", textContent: "", disabled: false, dataset: {}, handlers: {}, addEventListener(name, fn) { this.handlers[name] = fn; } },
    ]),
  );
  return { elements, getElementById(id) { return elements[id] || null; } };
}

test("retrieves only relevant memories and preserves their provenance", () => {
  const context = buildRelevantMemoryContext("مشروع الزيتون في جلمة", [
    { id: "m1", title: "مشروع الزيتون", content: "غراسة الزيتون في جلمة", source: "founder-note", evidence_level: "documented", created_at: "2026-11-24T10:00:00Z", tags: ["agriculture"] },
    { id: "m2", title: "معلومة غير مرتبطة", content: "موسيقى وسفر", source: "other", evidence_level: "unverified", created_at: "2026-11-24T11:00:00Z", tags: [] },
  ]);
  assert.match(context, /مشروع الزيتون/);
  assert.match(context, /founder-note/);
  assert.match(context, /documented/);
  assert.doesNotMatch(context, /موسيقى وسفر/);
});

test("returns an empty context when no memory matches the prompt", () => {
  assert.equal(buildRelevantMemoryContext("سؤال عن الكواكب", [
    { title: "مشروع الزيتون", content: "غراسة الزيتون", tags: [], source: "note" },
  ]), "");
});

test("bounds memory context size and selected record count", () => {
  const records = Array.from({ length: 20 }, (_, i) => ({
    id: String(i), title: "AYHEM project", content: "AYHEM project " + "x".repeat(2000),
    source: "test", evidence_level: "unverified", tags: [],
  }));
  const context = buildRelevantMemoryContext("AYHEM project", records);
  assert.ok(context.length <= 8000);
  assert.ok((context.match(/\[سجل ذاكرة مرجعي\]/g) || []).length <= 8);
});

test("keeps send tappable and explains that sign-in is required", async () => {
  const documentRef = fakeDocument();
  const result = await mountAyhemAIUI({
    documentRef,
    clientFactory: () => ({ health: async () => ({ ready: false }) }),
  });
  assert.equal(result.state, "not-authenticated");
  assert.equal(documentRef.elements.aiSendBtn.disabled, false);
  documentRef.elements.aiPrompt.value = "اختبار";
  await documentRef.elements.aiSendBtn.handlers.click();
  assert.match(documentRef.elements.aiOutput.textContent, /سجّل الدخول/);
});

test("enables chat after session check and renders returned text safely", async () => {
  const documentRef = fakeDocument();
  let received = "";
  const result = await mountAyhemAIUI({
    documentRef,
    clientFactory: () => ({
      health: async () => ({ ready: true }),
      ask: async prompt => { received = prompt; return { output: "<script>not HTML</script>", memoryRecordsUsed: 2 }; },
    }),
  });
  assert.equal(result.state, "authenticated");
  assert.equal(documentRef.elements.aiSendBtn.disabled, false);
  documentRef.elements.aiPrompt.value = "  حلل البيانات  ";
  await documentRef.elements.aiSendBtn.handlers.click();
  assert.equal(received, "حلل البيانات");
  assert.ok(documentRef.elements.aiOutput.textContent.startsWith("<script>not HTML</script>"));
  assert.doesNotMatch(documentRef.elements.aiOutput.textContent, /فحص AYHEM المحلي|عدم ظهور تحذير لا يثبت صحة الإجابة/);
  assert.equal(documentRef.elements.aiPrompt.value, "");
  assert.equal(documentRef.elements.aiConnectionStatus.textContent, "تم استلام الرد. استُخدمت 2 سجلات ذاكرة ذات صلة.");
});

test("reports a safe memory diagnostic code without blocking the AI response", async () => {
  const documentRef = fakeDocument();
  await mountAyhemAIUI({
    documentRef,
    clientFactory: () => ({
      health: async () => ({ ready: true }),
      ask: async () => ({ output: "رد", provider: "groq", memoryReadError: true, memoryReadErrorCode: "PGRST301" }),
    }),
  });
  documentRef.elements.aiPrompt.value = "اختبار";
  await documentRef.elements.aiSendBtn.handlers.click();
  assert.equal(documentRef.elements.aiOutput.textContent, "رد");
  assert.equal(documentRef.elements.aiConnectionStatus.textContent, "تم استلام الرد. تعذر قراءة الذاكرة؛ أُكملت المحادثة دون سياق ذاكرة. رمز التشخيص: PGRST301.");
});

test("never renders an unsafe memory diagnostic value", async () => {
  const documentRef = fakeDocument();
  await mountAyhemAIUI({
    documentRef,
    clientFactory: () => ({
      health: async () => ({ ready: true }),
      ask: async () => ({ output: "رد", memoryReadError: true, memoryReadErrorCode: "PGRST301\\nBearer secret-token" }),
    }),
  });
  documentRef.elements.aiPrompt.value = "اختبار";
  await documentRef.elements.aiSendBtn.handlers.click();
  assert.match(documentRef.elements.aiConnectionStatus.textContent, /رمز التشخيص: MEMORY_READ_FAILED\./);
  assert.doesNotMatch(documentRef.elements.aiConnectionStatus.textContent, /secret-token|Bearer/);
});

test("retains a working click handler when Supabase initialization fails", async () => {
  const documentRef = fakeDocument();
  const result = await mountAyhemAIUI({
    documentRef,
    clientFactory: async () => { throw new Error("network_unavailable"); },
  });
  assert.equal(result.state, "offline");
  assert.equal(documentRef.elements.aiSendBtn.disabled, false);
  documentRef.elements.aiPrompt.value = "اختبار";
  await documentRef.elements.aiSendBtn.handlers.click();
  assert.match(documentRef.elements.aiOutput.textContent, /تعذر تهيئة خدمة المصادقة/);
});

test("does not attach duplicate click listeners to the same button", async () => {
  const documentRef = fakeDocument();
  await mountAyhemAIUI({
    documentRef,
    clientFactory: () => ({ health: async () => ({ ready: false }) }),
  });
  const first = documentRef.elements.aiSendBtn.handlers.click;
  const second = await mountAyhemAIUI({
    documentRef,
    clientFactory: () => ({ health: async () => ({ ready: false }) }),
  });
  assert.equal(second.state, "already-mounted");
  assert.equal(documentRef.elements.aiSendBtn.handlers.click, first);
});


test("shows server-verified routing and request trace metadata when available", async () => {
  const documentRef = fakeDocument();
  await mountAyhemAIUI({
    documentRef,
    clientFactory: () => ({
      health: async () => ({ ready: true }),
      ask: async () => ({
        output: "رد تقني",
        provider: "groq",
        model: "openai/gpt-oss-120b",
        routingTier: "strong",
        routerInvoked: true,
        requestId: "123e4567-e89b-12d3-a456-426614174000",
        memoryWriteStatus: "not_performed_by_gateway",
      }),
    }),
  });
  documentRef.elements.aiPrompt.value = "حلل هذا النظام";
  await documentRef.elements.aiSendBtn.handlers.click();
  assert.match(documentRef.elements.aiConnectionStatus.textContent, /Groq/);
  assert.match(documentRef.elements.aiConnectionStatus.textContent, /Router: Strong → openai\/gpt-oss-120b/);
  assert.match(documentRef.elements.aiConnectionStatus.textContent, /123e4567-e89b-12d3-a456-426614174000/);
  assert.match(documentRef.elements.aiConnectionStatus.textContent, /بوابة AI لا تحفظ الذاكرة طويلة الأمد/);
});

test("keeps provider and model metadata out of the user-facing answer", async () => {
  const documentRef = fakeDocument();
  await mountAyhemAIUI({
    documentRef,
    clientFactory: () => ({
      health: async () => ({ ready: true }),
      ask: async () => ({ output: "أنا AYHEM AI.", provider: "groq", model: "openai/gpt-oss-20b" }),
    }),
  });
  documentRef.elements.aiPrompt.value = "ما المزوّد والنموذج؟";
  await documentRef.elements.aiSendBtn.handlers.click();
  assert.equal(documentRef.elements.aiOutput.textContent, "أنا AYHEM AI.");
  assert.equal(documentRef.elements.aiConnectionStatus.textContent, "تم استلام الرد. لم يُعثر على سجلات ذاكرة ذات صلة.");
});


test("recognizes explicit cloud-memory save commands and natural save requests", () => {
  assert.equal(
    parseAyhemExplicitMemorySave("احفظ هذه المعلومة في الذاكرة السحابية: اسم مشروعي هو AYHEM"),
    "اسم مشروعي هو AYHEM",
  );
  assert.equal(
    parseAyhemExplicitMemorySave("احفظ في الذاكرة السحابية: أفضل العمل خطوة بخطوة"),
    "أفضل العمل خطوة بخطوة",
  );
  assert.equal(
    parseAyhemExplicitMemorySave("اسمي أيمن سامي، وأنا مؤسس مشروع AYHEM. أعمل على مبادرة فلاحية للتصرف المستدام في الأراضي شبه الجافة بمنطقة جلمة في تونس. أريدك أن تحفظ هاتين المعلومتين في ذاكرتك إذا كانت خاصية الذاكرة متاحة لديك."),
    "اسمي أيمن سامي، وأنا مؤسس مشروع AYHEM. أعمل على مبادرة فلاحية للتصرف المستدام في الأراضي شبه الجافة بمنطقة جلمة في تونس.",
  );
  assert.equal(parseAyhemExplicitMemorySave("هل تستطيع حفظ هذه المعلومة؟"), null);
});

test("saves an explicit memory request through the authenticated cloud store without asking Groq", async () => {
  const documentRef = fakeDocument();
  let savedContent = "";
  let asked = false;
  await mountAyhemAIUI({
    documentRef,
    clientFactory: () => ({
      health: async () => ({ ready: true }),
      saveMemory: async content => {
        savedContent = content;
        return { id: "memory-1", content };
      },
      ask: async () => { asked = true; return { output: "unexpected" }; },
    }),
  });
  documentRef.elements.aiPrompt.value = "احفظ هذه المعلومة في الذاكرة السحابية: اسم مشروعي هو AYHEM";
  await documentRef.elements.aiSendBtn.handlers.click();
  assert.equal(savedContent, "اسم مشروعي هو AYHEM");
  assert.equal(asked, false);
  assert.match(documentRef.elements.aiOutput.textContent, /تم حفظ المعلومة في الذاكرة السحابية بنجاح/);
  assert.match(documentRef.elements.aiConnectionStatus.textContent, /تأكيد من قاعدة البيانات/);
});

test("parses only clearly marked automatic corrections", () => {
  assert.equal(parseAyhemAutomaticCorrection("تصحيح: اسمي أيهم"), "اسمي أيهم");
  assert.equal(parseAyhemAutomaticCorrection("أقصد: أريد جواباً مختصراً"), "أريد جواباً مختصراً");
  assert.equal(parseAyhemAutomaticCorrection("مرحبا، كيف يمكنني مساعدتك اليوم؟"), null);
});

test("automatically learns a clearly marked correction locally", async () => {
  const originalStorage = globalThis.localStorage;
  const values = new Map();
  globalThis.localStorage = {
    getItem: key => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
  };
  try {
    const documentRef = fakeDocument();
    await mountAyhemAIUI({
      documentRef,
      clientFactory: () => ({
        health: async () => ({ ready: true }),
        ask: async () => ({ output: "تم." }),
      }),
    });
    documentRef.elements.aiPrompt.value = "ما اسمي؟";
    await documentRef.elements.aiSendBtn.handlers.click();
    documentRef.elements.aiPrompt.value = "تصحيح: اسمي أيهم";
    await documentRef.elements.aiSendBtn.handlers.click();
    const saved = JSON.parse(values.get("AYHEM_LOCAL_LEARNING_V1") || "[]");
    assert.equal(saved.length, 1);
    assert.equal(saved[0].kind, "correction");
    assert.equal(saved[0].prompt, "ما اسمي؟");
    assert.equal(saved[0].correction, "اسمي أيهم");
  } finally {
    if (originalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = originalStorage;
  }
});


test("automatically selects durable non-sensitive facts and preferences only", () => {
  assert.equal(shouldAutoSaveAyhemMemory("أنا أعمل على مشروع AYHEM وأفضّل واجهة بسيطة وواضحة للهاتف."), true);
  assert.equal(shouldAutoSaveAyhemMemory("اسمي أيمن وأعمل في المجال الفلاحي منذ سنوات."), true);
  assert.equal(shouldAutoSaveAyhemMemory("ما اسمي؟"), false);
  assert.equal(shouldAutoSaveAyhemMemory("كلمة المرور الخاصة بي هي secret-123 وأعمل على المشروع"), false);
  assert.equal(shouldAutoSaveAyhemMemory("أعاني من مرض مزمن وأريد حفظ هذه المعلومة"), false);
});

test("writes durable facts to authenticated cloud memory before remote inference", async () => {
  const documentRef = fakeDocument();
  const saved = [];
  let askCount = 0;
  let memorySavedBeforeAsk = false;
  await mountAyhemAIUI({
    documentRef,
    clientFactory: () => ({
      health: async () => ({ ready: true }),
      ask: async () => { askCount++; memorySavedBeforeAsk = saved.length === 1; return { output: "فهمت تفضيلك." }; },
      saveMemory: async (content, tags) => { saved.push({ content, tags }); return { id: "cloud-memory-1", content }; },
    }),
  });
  documentRef.elements.aiPrompt.value = "أنا أعمل على مشروع AYHEM وأفضّل واجهة بسيطة وواضحة للهاتف.";
  await documentRef.elements.aiSendBtn.handlers.click();
  assert.equal(askCount, 1);
  assert.equal(saved.length, 1);
  assert.equal(memorySavedBeforeAsk, true, "durable memory must be written before provider inference");
  assert.equal(saved[0].content, "أنا أعمل على مشروع AYHEM وأفضّل واجهة بسيطة وواضحة للهاتف.");
  assert.ok(saved[0].tags.includes("automatic-learning"));
});

test("preserves durable memory even when the remote AI provider fails", async () => {
  const documentRef = fakeDocument();
  const saved = [];
  let askCount = 0;
  await mountAyhemAIUI({
    documentRef,
    clientFactory: () => ({
      health: async () => ({ ready: true }),
      saveMemory: async (content, tags) => { saved.push({ content, tags }); return { id: "cloud-memory-before-error", content }; },
      ask: async () => { askCount++; throw new Error("provider temporarily unavailable"); },
    }),
  });
  documentRef.elements.aiPrompt.value = "أنا أعمل على مشروع AYHEM وأفضّل واجهة بسيطة وواضحة للهاتف.";
  await documentRef.elements.aiSendBtn.handlers.click();
  assert.equal(saved.length, 1, "user fact must persist before inference");
  assert.equal(askCount, 1);
  assert.match(documentRef.elements.aiOutput.textContent, /provider temporarily unavailable/);
  assert.equal(documentRef.elements.aiConnectionStatus.textContent, "تعذّر إكمال الطلب. راجع الرسالة أعلاه قبل إعادة المحاولة.");
});

test("blocks repeated sends during a provider retry-after window", async () => {
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  const documentRef = fakeDocument();
  let askCount = 0;
  await mountAyhemAIUI({
    documentRef,
    clientFactory: () => ({
      health: async () => ({ ready: true }),
      ask: async () => {
        askCount++;
        const error = new Error("Groq rate limited");
        error.retryAfterSeconds = 30;
        throw error;
      },
    }),
  });
  let releaseCooldown;
  globalThis.setTimeout = callback => { releaseCooldown = callback; return 123; };
  globalThis.clearTimeout = () => {};
  try {
    documentRef.elements.aiPrompt.value = "حلل هذه البيانات";
    await documentRef.elements.aiSendBtn.handlers.click();
    assert.equal(askCount, 1);
    assert.equal(documentRef.elements.aiSendBtn.disabled, true, "send button must remain disabled during provider cooldown");
    documentRef.elements.aiPrompt.value = "أعد المحاولة";
    await documentRef.elements.aiSendBtn.handlers.click();
    assert.equal(askCount, 1, "repeated sends must not consume another request during cooldown");
    assert.match(documentRef.elements.aiOutput.textContent, /انتظر 30 ثانية/);
    releaseCooldown();
    assert.equal(documentRef.elements.aiSendBtn.disabled, false, "send button must re-enable after cooldown");
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }
});


test("preserves greeting-only model replies instead of converting them to the composer placeholder", () => {
  const greeting = "مرحباً! كيف يمكنني مساعدتك اليوم؟";
  assert.equal(cleanAyhemReply(greeting), greeting);
  assert.equal(cleanAyhemReply(greeting + " أستطيع مساعدتك في ذلك."), "أستطيع مساعدتك في ذلك.");
});

test("recognizes common Arabic and French greetings locally", () => {
  assert.match(getAyhemLocalGreeting("مرحبا"), /أهلاً وسهلاً/);
  assert.match(getAyhemLocalGreeting("أهلا وسهلا"), /أهلاً وسهلاً/);
  assert.match(getAyhemLocalGreeting("السلام عليكم"), /وعليكم السلام/);
  assert.match(getAyhemLocalGreeting("bonjour"), /أهلاً وسهلاً/);
  assert.equal(getAyhemLocalGreeting("salutv"), null);
});

test("answers greetings without calling the AI provider or consuming provider quota", async () => {
  const documentRef = fakeDocument();
  let asked = false;
  await mountAyhemAIUI({
    documentRef,
    clientFactory: () => ({
      health: async () => ({ ready: true }),
      ask: async () => { asked = true; return { output: "unexpected" }; },
    }),
  });
  documentRef.elements.aiPrompt.value = "مرحبا";
  await documentRef.elements.aiSendBtn.handlers.click();
  assert.equal(asked, false);
  assert.match(documentRef.elements.aiOutput.textContent, /أهلاً وسهلاً/);
  assert.match(documentRef.elements.aiConnectionStatus.textContent, /محلياً/);
});


test("explicit project summary save command creates a separate project-summary record", () => {
  assert.equal(parseAyhemExplicitProjectSummarySave("احفظ ملخص المشروع في الذاكرة السحابية: ملخص مشروع AYHEM التجريبي."), "ملخص مشروع AYHEM التجريبي.");
  assert.equal(parseAyhemExplicitProjectSummarySave("احفظ هذه المعلومة في الذاكرة السحابية: ملاحظة عادية."), null);
});


test("Arabic script is Arabic by default and Urdu requires Urdu lexical evidence", async () => {
  const { detectAyhemLanguage } = await import("./ayhem-language-intelligence.mjs");
  assert.equal(detectAyhemLanguage("أنا اسمي أيمن").language, "ar");
  assert.equal(detectAyhemLanguage("من أنت ومن مطورك؟").language, "ar");
  assert.equal(detectAyhemLanguage("ايمن سامي").language, "ar");
  assert.equal(detectAyhemLanguage("آپ کا نام ایمن ہے").language, "ur");
});

test("keeps the prior language when a later message has no language signal", async () => {
  const { detectAyhemLanguage } = await import("./ayhem-language-intelligence.mjs");
  const prior = detectAyhemLanguage("أنا أتحدث العربية");
  assert.equal(detectAyhemLanguage("???", prior).language, "ar");
});

test("parses explicit confirmation to save a recently self-identified name", () => {
  const turns = [
    { role: "user", content: "انا اسمي ايمن" },
    { role: "assistant", content: "أهلاً أيمن." },
    { role: "user", content: "ايمن سامي" },
  ];
  assert.equal(parseAyhemConfirmPreviousFactSave("ثبت هذا", turns), "اسم المستخدم: ايمن سامي");
  assert.equal(parseAyhemConfirmPreviousFactSave("ثبت هذا", [{ role: "user", content: "ما عاصمة فرنسا؟" }]), null);
});

test("accepts concise name introductions for automatic durable-memory capture", () => {
  assert.equal(shouldAutoSaveAyhemMemory("انا اسمي ايمن"), true);
  assert.equal(shouldAutoSaveAyhemMemory("اسمي أيمن سامي"), true);
  assert.equal(shouldAutoSaveAyhemMemory("ما اسمي؟"), false);
  assert.equal(shouldAutoSaveAyhemMemory("كلمة السر secret-123"), false);
});
