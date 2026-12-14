/**
 * AYHEM AI Gateway UI.
 * Mounts its click handler before any network initialization so the UI never
 * becomes inert while Supabase or the module CDN is loading.
 */
function withTimeout(promise, label, ms = 10000) {
  let timer;
  return Promise.race([
    Promise.resolve(promise),
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(label + "_timeout_" + ms + "ms")), ms); }),
  ]).finally(() => clearTimeout(timer));
}

import { buildRelevantMemoryContext, buildAyhemProjectSummaryContext } from "./ayhem-memory-context.js";
import { detectAyhemLanguage, buildAyhemLanguageContext, buildAyhemUniversalInstructionPrompt } from "./ayhem-language-intelligence.mjs";
import { createAyhemLocalLearningStore } from "./ayhem-local-learning.js";
import { queueAyhemFederationMemory, listLocalAyhemFederationMemory } from "../supabase/ayhem-federation-sync.js?v=20261202-federation1";
import { createAyhemReasoningPlan, buildAyhemReasoningContext } from "./ayhem-reasoning-core.js";
import { buildAyhemVerificationContext, verifyAyhemAnswer } from "./ayhem-verification-core.js";
export { buildRelevantMemoryContext } from "./ayhem-memory-context.js";

export function cleanAyhemReply(value) {
  const text = typeof value === "string" ? value : "";
  const cleaned = text.replace(/^\s*(?:مرحبًا|مرحباً|مرحبا)[!！،,.\s]*(?:كيف يمكنني مساعدتك اليوم؟|كيف أستطيع مساعدتك اليوم؟)[!！،,.\s]*/u, "").trim();
  // A greeting-only answer is valid content; never replace it with the composer placeholder.
  return cleaned || text.trim();
}

export function getAyhemLocalGreeting(prompt) {
  if (typeof prompt !== "string") return null;
  const normalized = prompt.toLocaleLowerCase("ar")
    .normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670\u0640]/gu, "")
    .replace(/[أإآ]/gu, "ا")
    .replace(/[؟?!！،,؛;:\sـ]/gu, "");
  if (!normalized || normalized.length > 80) return null;
  if (/^(?:السلامعليكم|سلامعليكم)$/u.test(normalized)) return "وعليكم السلام ورحمة الله وبركاته، أهلاً وسهلاً بك. كيف يمكنني مساعدتك؟";
  if (/^(?:صباحالخير)$/u.test(normalized)) return "صباح النور والسرور، أهلاً وسهلاً بك.";
  if (/^(?:مساءالخير)$/u.test(normalized)) return "مساء النور، أهلاً وسهلاً بك.";
  if (/^(?:مرحبا|مرحب|اهلا|اهلاوسهلا|اهلين|هاي|hello|hi|bonjour|salut)$/u.test(normalized)) return "أهلاً وسهلاً! كيف يمكنني مساعدتك اليوم؟";
  return null;
}

export function parseAyhemAutomaticCorrection(prompt) {
  if (typeof prompt !== "string") return null;
  const match = prompt.trim().match(/^(?:تصحيح|التصحيح|أقصد|بل الصحيح|لا،? الصحيح)\s*[:：،-]?\s*([\s\S]{3,})$/u);
  return match?.[1]?.trim() || null;
}

/** Save only clear, non-sensitive user facts/preferences; never archive every chat turn. */
export function shouldAutoSaveAyhemMemory(prompt) {
  if (typeof prompt !== "string") return false;
  const value = prompt.trim();
  if (value.length < 5 || value.length > 1800 || /[؟?]\s*$/u.test(value)) return false;
  if (/\b(?:password|passwd|api[_ -]?key|secret|token|otp|cvv|pin)\b|كلمة المرور|كلمة السر|رمز التحقق|مفتاح سري|بطاقة بنكية/iu.test(value)) return false;
  if (/\b(?:diagnosis|medication|medical condition|religion|political party|sexual orientation)\b|مرض|دواء|تشخيص|علاج|ديانة|دين|مذهب|حزب سياسي|ميول جنسية|حياة جنسية/iu.test(value)) return false;
  if (/^(?:احفظ|سجّل|سجل)\b/u.test(value)) return false;
  return /(?:اسمي|أنا\s+|أعمل|اعمل|مهنتي|مشروعي|مشروعنا|أفضل|افضل|أفضّل|تفضيلي|أحب|احب|لا أحب|لا احب|أريدك أن تتذكر|أريدك أن تحفظ|تصحيح:|أقصد:|je m'appelle|je travaille|mon projet|je préfère|my name is|i work|my project|i prefer|remember that)/iu.test(value);
}

export function parseAyhemExplicitProjectSummarySave(prompt) {
  if (typeof prompt !== "string") return null;
  const match = prompt.trim().match(/^(?:احفظ|سجّل|سجل)\s+(?:ملخص|خلاصة)\s+(?:المشروع|مشروع)\s+(?:في\s+الذاكرة\s+السحابية\s*)?[:：]\s*([\s\S]{8,})$/u);
  return match?.[1]?.trim() || null;
}

/**
 * Resolve a short "ثبت هذا" command only when the recent conversation contains
 * an explicit self-identification. This prevents saving arbitrary questions or
 * assistant-generated claims as user profile facts.
 */
export function parseAyhemConfirmPreviousFactSave(prompt, conversationTurns = []) {
  if (typeof prompt !== "string" || !Array.isArray(conversationTurns)) return null;
  const command = prompt.toLocaleLowerCase("ar").normalize("NFKC")
    .replace(/[\\u064B-\\u065F\\u0670\\u0640]/gu, "")
    .replace(/[أإآ]/gu, "ا").replace(/[؟?!！،,؛;:.\\sـ]/gu, "");
  if (!/^(?:ثبت(?:هذا|هذه|ذلك)|احفظ(?:هذا|هذه)|تذكر(?:هذا|هذه)|rememberthis|savethis)$/u.test(command)) return null;

  let confirmedName = "";
  for (const turn of conversationTurns.slice(-12)) {
    if (turn?.role !== "user" || typeof turn.content !== "string") continue;
    const value = turn.content.trim().replace(/[.!؟?،,؛;:]+$/u, "").trim();
    const introduction = value.match(/^(?:أنا\\s+)?اسمي\\s+([\\p{L}][\\p{L}\\s.'’-]{0,60})$/u);
    if (introduction?.[1]) {
      confirmedName = introduction[1].trim();
      continue;
    }
    if (confirmedName && /^[\\p{L}][\\p{L}\\s.'’-]{1,60}$/u.test(value) && value.trim().split(/\\s+/u).length <= 4) {
      confirmedName = value.trim();
    }
  }
  return confirmedName ? "اسم المستخدم: " + confirmedName : null;
}

/** Save a recent self-identification only after a direct user confirmation. */
export function parseAyhemConfirmPreviousFactSave(prompt, conversationTurns = []) {
  if (typeof prompt !== "string" || !Array.isArray(conversationTurns)) return null;
  const command = prompt.toLocaleLowerCase("ar").normalize("NFKC")
    .replace(/[\\u064B-\\u065F\\u0670\\u0640]/gu, "")
    .replace(/[أإآ]/gu, "ا").replace(/[؟?!！،,؛;:.\\sـ]/gu, "");
  if (!/^(?:ثبت(?:هذا|هذه|ذلك)|احفظ(?:هذا|هذه)|تذكر(?:هذا|هذه)|rememberthis|savethis)$/u.test(command)) return null;
  let name = "";
  for (const turn of conversationTurns.slice(-12)) {
    if (turn?.role !== "user" || typeof turn.content !== "string") continue;
    const value = turn.content.trim().replace(/[.!؟?،,؛;:]+$/u, "").trim();
    const named = value.match(/^(?:(?:أنا|انا)\\s+)?اسمي\\s+([\\p{L}][\\p{L}\\s.'’-]{0,60})$/u);
    if (named?.[1]) { name = named[1].trim(); continue; }
    if (name && /^[\\p{L}][\\p{L}\\s.'’-]{1,60}$/u.test(value) && value.split(/\\s+/u).length <= 4) name = value;
  }
  return name ? "اسم المستخدم: " + name : null;
}

export function parseAyhemExplicitMemorySave(prompt) {
  if (typeof prompt !== "string") return null;
  const value = prompt.trim();
  const commandPatterns = [
    /^(?:احفظ|سجّل|سجل)\s+(?:هذه المعلومة|المعلومة)\s+في\s+الذاكرة\s+السحابية\s*[:：]\s*([\s\S]+)$/u,
    /^(?:احفظ|سجّل|سجل)\s+في\s+الذاكرة\s+السحابية\s*[:：]\s*([\s\S]+)$/u,
  ];
  for (const pattern of commandPatterns) {
    const match = value.match(pattern);
    if (match?.[1]?.trim()) return match[1].trim();
  }

  // Recognize a clear save request appended after the facts.
  // Save only the factual prefix, not the request itself.
  const naturalRequest = value.match(
    /^([\s\S]{8,}?)([،,؛;.])?\s*(?:(?:أريدك|أرجوك|ارجوك|من فضلك)\s*)?(?:أن\s*)?(?:تحفظ|تسجل|تسجّل|تخزن|تخزّن)\s+(?:(?:هذه|هاته|هاتين|تلك)\s*)?(?:المعلومة|المعلومات|المعلومتين|ما\s+ذكرته)?\s*(?:في\s+)?(?:ذاكرتك|الذاكرة(?:\s+السحابية)?)(?:\s|$)/u,
  );
  if (naturalRequest?.[1]?.trim()) return naturalRequest[1].trim() + (naturalRequest[2] || "");
  return null;
}

async function createSupabaseAIClient({ documentRef = globalThis.document } = {}) {
  await import("../supabase/public-config.js");
  const { getAyhemSupabaseClient, getAyhemSession } = await import("../supabase/ayhem-supabase-auth.js?v=20261129-signup1");
  const { createAyhemRemoteMemoryStore } = await import("../supabase/ayhem-remote-memory.js?v=20261124-3");
  const supabase = getAyhemSupabaseClient();
  const memoryStore = createAyhemRemoteMemoryStore();
  return Object.freeze({
    async health() {
      const session = await getAyhemSession();
      return { ready: Boolean(session?.access_token), session: session || null };
    },
    onAuthStateChange(callback) {
      const { data } = supabase.auth.onAuthStateChange((event, session) => callback(event, session));
      return () => data.subscription.unsubscribe();
    },
    async saveMemory(content, tags = ["user-memory", "explicit-save"]) {
      const session = await getAyhemSession();
      if (!session?.access_token || !session?.user?.id) throw new Error("authentication_required");
      const existing = await memoryStore.list({ limit: 100 });
      const normalizedContent = content.trim().toLocaleLowerCase("ar").replace(/\s+/gu, " ");
      const duplicate = existing.find(record => typeof record?.content === "string" && record.content.trim().toLocaleLowerCase("ar").replace(/\s+/gu, " ") === normalizedContent);
      if (duplicate) return duplicate;
      const saved = await memoryStore.append({
        id: "ayhem-user-memory-" + globalThis.crypto.randomUUID(),
        title: content.length > 100 ? content.slice(0, 97) + "..." : content,
        content,
        createdAt: new Date().toISOString(),
        status: "user_provided",
        source: "ayhem-explicit-chat-save",
        tags: Array.isArray(tags) ? tags.filter(tag => typeof tag === "string").slice(0, 8) : ["user-memory", "explicit-save"],
        confidence: 1,
      });
      let federationSync = { status: "not_queued" };
      try {
        const queued = await queueAyhemFederationMemory(saved);
        federationSync = { status: queued.sync || "queued" };
      } catch {
        // The account cloud-memory append already succeeded; federation queue
        // errors must never roll back or hide that durable memory record.
        federationSync = { status: "local_queue_unavailable" };
      }
      return Object.freeze({ ...saved, federationSync });
    },
    async ask(prompt, reasoningContext = "", localLearningContext = "", conversationHistory = []) {
      const session = await getAyhemSession();
      if (!session?.access_token) throw new Error("authentication_required");
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 30000);
      try {
        let memoryContext = "";
        let memoryRecordsUsed = 0;
        let projectSummaryContext = "";
        let memoryReadError = false;
        let memoryReadErrorCode = "";
        // Private memory remains stored and owner-scoped. Sharing with the
        // external AI provider stays disabled until explicit user consent.
        const allowMemorySharing = false;
        try {
          const records = await memoryStore.list({ limit: 100 });
          let localRecords = [];
          try {
            localRecords = await listLocalAyhemFederationMemory();
          } catch {
            // Cloud memory remains available if this device cannot open its local federation store.
          }
          const knownContent = new Set(records.map(record =>
            typeof record?.content === "string"
              ? record.content.trim().toLocaleLowerCase("ar").replace(/\s+/gu, " ")
              : ""
          ));
          const localContextRecords = localRecords
            .filter(record => typeof record?.content === "string")
            .map(record => ({
              id: record.id,
              title: record.content.slice(0, 100),
              content: record.content,
              source: record.source,
              evidence_level: record.status,
              created_at: record.createdAt,
              tags: record.tags,
            }))
            .filter(record => {
              const normalized = record.content.trim().toLocaleLowerCase("ar").replace(/\s+/gu, " ");
              if (knownContent.has(normalized)) return false;
              knownContent.add(normalized);
              return true;
            });
          const combinedRecords = [...records, ...localContextRecords];
          memoryContext = buildRelevantMemoryContext(prompt, combinedRecords);
          projectSummaryContext = buildAyhemProjectSummaryContext(combinedRecords);
          memoryRecordsUsed = memoryContext
            ? memoryContext.split("[سجل ذاكرة مرجعي]").length - 1
            : 0;
        } catch (memoryError) {
          // Keep chat available, but preserve only a safe diagnostic identifier.
          // Never expose raw messages, tokens, user IDs, or memory contents.
          memoryReadError = true;
          const candidate = typeof memoryError?.code === "string"
            ? memoryError.code
            : typeof memoryError?.name === "string" ? memoryError.name : "";
          memoryReadErrorCode = /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(candidate)
            ? candidate
            : "MEMORY_READ_FAILED";
        }

        const { data, error } = await supabase.functions.invoke("ayhem-openai-chat", {
          body: {
            message: prompt,
            reasoning_context: typeof reasoningContext === "string" ? reasoningContext.slice(0, 4000) : "",
            conversation_history: Array.isArray(conversationHistory) ? conversationHistory.slice(-8).map(turn => ({ role: turn?.role === "assistant" ? "assistant" : "user", content: typeof turn?.content === "string" ? turn.content.slice(0, 900) : "" })).filter(turn => turn.content.trim()) : [],
            memory_context: allowMemorySharing ? memoryContext : "",
            project_summary_context: allowMemorySharing ? projectSummaryContext : "",
            local_learning_context: allowMemorySharing ? localLearningContext : "",
            memory_sharing_consent: allowMemorySharing,
          },
          signal: controller.signal,
        });
        if (error) {
          const context = error.context;
          if (context && typeof context.json === "function") {
            try {
              const payload = await context.clone().json();
              if (typeof payload?.error === "string") {
                const retryAfter = Number(payload.retry_after_seconds ?? context.headers?.get?.("Retry-After") ?? 0);
                const suffix = Number.isFinite(retryAfter) && retryAfter > 0
                  ? " أعد المحاولة بعد " + Math.ceil(retryAfter) + " ثانية."
                  : "";
                const requestError = new Error(payload.error + suffix);
                if (Number.isFinite(retryAfter) && retryAfter > 0) {
                  requestError.retryAfterSeconds = Math.min(3600, Math.ceil(retryAfter));
                }
                throw requestError;
              }
            } catch (parseError) {
              if (parseError instanceof Error && parseError.message !== "Unexpected end of JSON input") throw parseError;
            }
          }
          throw new Error(error.message || "تعذّر الوصول إلى بوابة AYHEM.");
        }
        const reply = typeof data?.reply === "string" ? data.reply.trim() : "";
        if (!reply) throw new Error(data?.error || "لم يصل رد نصي من AYHEM.");
        return { output: reply, provider: data.provider || "unknown", model: typeof data.model === "string" ? data.model : "", memoryRecordsUsed: allowMemorySharing ? memoryRecordsUsed : 0, memoryReadError, memoryReadErrorCode, memorySharingDisabled: !allowMemorySharing, routingTier: typeof data.routing_tier === "string" ? data.routing_tier : "unknown", requestId: typeof data.request_id === "string" ? data.request_id : "", routerInvoked: data.router_invoked === true, memoryContextIncluded: data.memory_context_included === true, memoryWriteStatus: typeof data.memory_write_status === "string" ? data.memory_write_status : "unknown" };
      } catch (error) {
        if (controller.signal.aborted) throw new Error("انتهت مهلة الواجهة بعد 30 ثانية. أعد المحاولة.");
        throw error;
      } finally {
        clearTimeout(timeout);
      }
    },
  });
}


function renderAyhemAssistantMessage(target, content, documentRef) {
  if (!target || !documentRef?.createElement) { if (target) target.textContent = content; return; }
  target.replaceChildren();
  target.classList?.remove("is-thinking");
  const lines = String(content || "").replace(/\r\n?/g, "\n").split("\n");
  const animatedBlocks = [];
  let list = null, code = null, paragraph = [];
  const addBlock = (node) => { target.append(node); animatedBlocks.push(node); };
  const appendInline = (parent, value) => {
    const pattern = /(\*\*[^*]+\*\*|\x60[^\x60]+\x60)/g;
    let cursor = 0;
    for (const match of value.matchAll(pattern)) {
      if (match.index > cursor) parent.append(documentRef.createTextNode(value.slice(cursor, match.index)));
      const token = match[0], strong = token.startsWith("**");
      const node = documentRef.createElement(strong ? "strong" : "code");
      node.textContent = strong ? token.slice(2, -2) : token.slice(1, -1);
      parent.append(node); cursor = match.index + token.length;
    }
    if (cursor < value.length) parent.append(documentRef.createTextNode(value.slice(cursor)));
  };
  const flushParagraph = () => {
    if (!paragraph.length) return;
    const text = paragraph.join(" ").trim();
    const sentences = text.match(/[^.!؟]+[.!؟]+|[^.!؟]+$/gu) || [text];
    for (const sentence of sentences) {
      if (!sentence.trim()) continue;
      const p = documentRef.createElement("p");
      p.className = "ai-md-paragraph ai-sentence";
      appendInline(p, sentence.trim());
      addBlock(p);
    }
    paragraph = [];
  };
  for (const line of lines) {
    if (line.startsWith("\x60\x60\x60")) {
      flushParagraph(); list = null;
      if (code) { addBlock(code); code = null; }
      else { code = documentRef.createElement("pre"); code.className = "ai-md-code"; }
      continue;
    }
    if (code) { code.append(documentRef.createTextNode(line + "\n")); continue; }
    if (!line.trim()) { flushParagraph(); list = null; continue; }
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      flushParagraph(); list = null;
      const h = documentRef.createElement("h" + Math.min(heading[1].length + 1, 4));
      appendInline(h, heading[2]); addBlock(h); continue;
    }
    const item = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.+)$/);
    if (item) {
      flushParagraph();
      if (!list) { list = documentRef.createElement("ul"); list.className = "ai-md-list"; target.append(list); }
      const li = documentRef.createElement("li"); appendInline(li, item[1]); list.append(li); animatedBlocks.push(li); continue;
    }
    list = null; paragraph.push(line.trim());
  }
  flushParagraph(); if (code) addBlock(code);

  // Clear all reply text first so the message grows naturally from its starting point.
  const originalText = new Map();
  for (const block of animatedBlocks) {
    const walker = documentRef.createTreeWalker(block, 4);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      originalText.set(node, node.textContent || "");
      node.textContent = "";
    }
  }
  target.classList?.add("is-streaming");
  const revealBlock = async (block) => {
    const walker = documentRef.createTreeWalker(block, 4);
    const textNodes = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode);
    for (const node of textNodes) {
      const fullText = originalText.get(node) || "";
      for (let i = 0; i < fullText.length; i++) {
        node.textContent += fullText[i];
        if (i % 6 === 0) block.scrollIntoView?.({ block: "end", behavior: "auto" });
        if (i < fullText.length - 1) await new Promise(resolve => setTimeout(resolve, 14));
      }
    }
    block.scrollIntoView?.({ block: "end", behavior: "smooth" });
  };
  (async () => {
    for (const block of animatedBlocks) await revealBlock(block);
    target.classList?.remove("is-streaming");
    target.scrollIntoView?.({ block: "end", behavior: "smooth" });
    const actions = documentRef.createElement("div"); actions.className = "ai-message-actions";
    const copy = documentRef.createElement("button"); copy.type = "button";
    copy.className = "ai-copy-button"; copy.textContent = "نسخ الرد";
    copy.addEventListener("click", async () => {
      try { await globalThis.navigator?.clipboard?.writeText?.(String(content || "")); copy.textContent = "تم النسخ"; }
      catch { copy.textContent = "تعذر النسخ"; }
    });
    actions.append(copy); target.append(actions);
  })();
}
export async function mountAyhemAIUI({ documentRef = globalThis.document, clientFactory = createSupabaseAIClient } = {}) {
  const status = documentRef?.getElementById("aiConnectionStatus");
  const input = documentRef?.getElementById("aiPrompt");
  const send = documentRef?.getElementById("aiSendBtn");
  let output = documentRef?.getElementById("aiOutput");
  const conversation = documentRef?.getElementById("aiConversation");
  if (!status || !input || !send || !output) return Object.freeze({ state: "not-mounted" });
  if (send.dataset?.ayhemAiMounted === "true") return Object.freeze({ state: "already-mounted" });
  if (send.dataset) send.dataset.ayhemAiMounted = "true";

  let client = null;
  let authenticated = false;
  let sending = false;
  let initialized = false;
  let retryBlockedUntil = 0;
  let retryTimer = null;
  let voiceModeEnabled = false;
  let speechRecognition = null;
  const voiceButton = documentRef?.getElementById("aiVoiceBtn");
  let initializationError = null;
  const learning = createAyhemLocalLearningStore();
  let activePrompt = "";
  let lastAssistantPrompt = "";
  let activeMemoryUserId = null;
  // Session-only conversation memory; it is discarded on page reload and never persisted.
  const shortTermTurns = [];

  const scrollConversationToLatest = () => {
    if (!conversation) return;
    const view = documentRef.defaultView;
    const scroll = () => {
      conversation.scrollTop = Math.max(0, conversation.scrollHeight - conversation.clientHeight);
    };
    if (typeof view?.requestAnimationFrame === "function") {
      view.requestAnimationFrame(() => view.requestAnimationFrame(scroll));
    } else scroll();
  };

  // Keep the newest reply in view whenever its content or layout changes.
  // This also covers delayed font/layout changes and the Android keyboard viewport.
  const viewForObservers = documentRef.defaultView;
  const ConversationMutationObserver = viewForObservers?.MutationObserver;
  if (conversation && typeof ConversationMutationObserver === "function") {
    const conversationObserver = new ConversationMutationObserver(() => scrollConversationToLatest());
    conversationObserver.observe(conversation, { childList: true, subtree: true, characterData: true });
  }
  const ConversationResizeObserver = viewForObservers?.ResizeObserver;
  let conversationResizeObserver = null;
  if (conversation && typeof ConversationResizeObserver === "function") {
    conversationResizeObserver = new ConversationResizeObserver(() => scrollConversationToLatest());
    conversationResizeObserver.observe(conversation);
    if (output) conversationResizeObserver.observe(output);
  }

  const createElement = typeof documentRef.createElement === "function"
    ? tag => documentRef.createElement(tag)
    : () => ({ style: {}, addEventListener() {}, append() {}, setAttribute() {}, value: "", textContent: "", hidden: false });
  const reasoningPanel = createElement("section");
  reasoningPanel.className = "ai-reasoning-plan";
  reasoningPanel.hidden = true;
  reasoningPanel.style.cssText = "margin-top:12px;padding:14px;border:1px solid rgba(110,168,254,.25);border-radius:12px";
  const reasoningTitle = createElement("strong");
  reasoningTitle.textContent = "خطة التفكير المحلية";
  const reasoningBody = createElement("div");
  reasoningPanel.append(reasoningTitle, reasoningBody);

  const feedbackPanel = createElement("section");
  feedbackPanel.className = "ai-learning-feedback";
  feedbackPanel.hidden = true;
  feedbackPanel.style.cssText = "margin-top:12px;padding:14px;border:1px solid rgba(110,168,254,.35);border-radius:12px";
  const feedbackTitle = createElement("strong");
  feedbackTitle.textContent = "تعلّم أيهم من تقييمك (محلي ومجاني)";
  const feedbackHint = createElement("p");
  feedbackHint.textContent = "لا يحفظ أيهم المحادثات تلقائياً. احفظ التصحيح أو التقييم الذي تختاره فقط على هذا الجهاز.";
  const correctionInput = createElement("textarea");
  correctionInput.rows = 3;
  correctionInput.maxLength = 4000;
  correctionInput.placeholder = "اكتب التصحيح أو المعلومة التي تريد من أيهم الاستفادة منها...";
  correctionInput.style.cssText = "width:100%;margin:8px 0;padding:10px;border-radius:10px;background:#0b1020;color:inherit;border:1px solid rgba(255,255,255,.18);font:inherit";
  const feedbackActions = createElement("div");
  feedbackActions.style.cssText = "display:flex;gap:8px;flex-wrap:wrap";
  const helpfulButton = createElement("button");
  helpfulButton.type = "button";
  helpfulButton.textContent = "إجابة مفيدة";
  const correctionButton = createElement("button");
  correctionButton.type = "button";
  correctionButton.textContent = "حفظ التصحيح والتعلّم";
  const feedbackStatus = createElement("p");
  feedbackStatus.setAttribute("role", "status");
  feedbackActions.append(helpfulButton, correctionButton);
  feedbackPanel.append(feedbackTitle, feedbackHint, correctionInput, feedbackActions, feedbackStatus);
  if (output.parentNode) {
    output.parentNode.insertBefore(feedbackPanel, output.nextSibling);
    output.parentNode.insertBefore(reasoningPanel, feedbackPanel.nextSibling);
  }

  helpfulButton.addEventListener("click", () => {
    if (!activePrompt) return;
    try {
      const result = learning.recordFeedback({ prompt: activePrompt, kind: "helpful" });
      feedbackStatus.textContent = result.saved
        ? "تم حفظ تقييمك محلياً. عدد سجلات التعلّم: " + learning.stats().total
        : "تعذر الحفظ المحلي: " + result.reason;
    } catch (error) { feedbackStatus.textContent = String(error?.message || error); }
  });
  correctionButton.addEventListener("click", () => {
    if (!activePrompt) return;
    try {
      const result = learning.recordFeedback({ prompt: activePrompt, kind: "correction", correction: correctionInput.value });
      feedbackStatus.textContent = result.saved
        ? "تم حفظ التصحيح محلياً وسيُسترجع عند الأسئلة المشابهة. إجمالي التصحيحات: " + learning.stats().corrections
        : "تعذر الحفظ المحلي: " + result.reason;
      if (result.saved) correctionInput.value = "";
    } catch (error) { feedbackStatus.textContent = String(error?.message || error); }
  });

  const renderAuth = (signedIn, userId = null) => {
    const nextUserId = signedIn && typeof userId === "string" ? userId : null;
    if (nextUserId !== activeMemoryUserId) shortTermTurns.length = 0;
    activeMemoryUserId = nextUserId;
    authenticated = Boolean(signedIn);
    send.disabled = sending;
    status.textContent = authenticated ? "متصل" : "سجّل الدخول للبدء";
    // Auth refresh events can arrive after a reply. Never replace a chat
    // message with the initial placeholder once the conversation has started.
    const conversationStarted = Boolean(conversation?.querySelector?.(".user-message"));
    if (!sending && initialized && !conversationStarted) {
      // Keep the conversation canvas clean; connection state remains in the top bar.
      output.textContent = "";
    }
  };

  const handleSend = async () => {
    const prompt = typeof input.value === "string" ? input.value.trim() : "";
    if (!prompt) { output.textContent = "اكتب سؤالاً أولاً."; status.textContent = "بانتظار رسالتك."; return; }
    if (sending) return;
    const retryRemaining = Math.ceil((retryBlockedUntil - Date.now()) / 1000);
    if (retryRemaining > 0) {
      output.textContent = "بلغ مزوّد الذكاء حد الاستخدام. انتظر " + retryRemaining + " ثانية قبل إعادة المحاولة.";
      status.textContent = "إعادة الإرسال متوقفة مؤقتاً لتجنب استهلاك طلبات إضافية.";
      return;
    }
    if (initializationError) {
      output.textContent = "تعذر تهيئة خدمة المصادقة: " + initializationError;
      status.textContent = "فشل إعداد اتصال AYHEM/Supabase.";
      return;
    }
    if (!client || !initialized) {
      output.textContent = "ما زالت وحدة الاتصال تتهيأ. انتظر لحظة ثم أعد المحاولة.";
      status.textContent = "جارٍ تهيئة اتصال AYHEM/Supabase...";
      return;
    }
    if (!authenticated) {
      output.textContent = "لم يتم العثور على جلسة دخول. سجّل الدخول من القسم أعلاه ثم أعد المحاولة.";
      status.textContent = "تسجيل الدخول مطلوب قبل إرسال الرسائل.";
      return;
    }
    sending = true;
    send.disabled = true;
    if (conversation && typeof documentRef.createElement === "function") {
      const welcome = conversation.querySelector?.(".welcome-card");
      if (welcome) welcome.remove();
      const userBubble = documentRef.createElement("div");
      userBubble.className = "user-message";
      userBubble.textContent = prompt;
      conversation.append(userBubble);
      const assistantBubble = documentRef.createElement("div");
      assistantBubble.className = "assistant-message";
      assistantBubble.setAttribute("role", "status");
      assistantBubble.textContent = "أيهم يفهم سؤالك ويجهّز الإجابة";
      assistantBubble.classList.add("is-thinking");
      assistantBubble.setAttribute("aria-label", "أيهم يعالج سؤالك الآن");
      conversation.append(assistantBubble);
      output = assistantBubble;
      conversationResizeObserver?.observe(assistantBubble);
      conversation.append(feedbackPanel, reasoningPanel);
      scrollConversationToLatest();
    }
    const showThinkingStage = async message => {
      output.textContent = message;
      status.textContent = message;
      output.classList?.add("is-thinking");
      const view = documentRef.defaultView;
      if (typeof view?.requestAnimationFrame === "function") {
        await new Promise(resolve => view.requestAnimationFrame(() => resolve()));
      }
    };
    await showThinkingStage("١/٥ — تحليل السؤال وفهم المطلوب…");
    try {
      const localGreeting = getAyhemLocalGreeting(prompt);
      if (localGreeting) {
        renderAyhemAssistantMessage(output, localGreeting, documentRef);
        scrollConversationToLatest();
        status.textContent = "تم الرد على التحية محلياً دون الاتصال بمزوّد الذكاء.";
        feedbackPanel.hidden = true;
        reasoningPanel.hidden = true;
        input.value = "";
        return;
      }
      const automaticCorrection = parseAyhemAutomaticCorrection(prompt);
      let automaticCorrectionSaved = false;
      if (automaticCorrection && lastAssistantPrompt) {
        const learned = learning.recordFeedback({
          prompt: lastAssistantPrompt,
          kind: "correction",
          correction: automaticCorrection,
        });
        automaticCorrectionSaved = learned.saved === true;
      }
      activePrompt = prompt;
      const explicitProjectSummary = parseAyhemExplicitProjectSummarySave(prompt);
      if (explicitProjectSummary) {
        if (typeof client.saveMemory !== "function") throw new Error("cloud_memory_save_unavailable");
        const saved = await client.saveMemory(explicitProjectSummary, ["user-memory", "explicit-save", "project-summary"]);
        renderAyhemAssistantMessage(output, "تم حفظ ملخص المشروع في الذاكرة السحابية مع وسمه ليسترجع كملخص مشروع عند الموافقة على مشاركة الذاكرة.\n\n" + saved.content, documentRef);
        scrollConversationToLatest();
        status.textContent = "تأكيد من قاعدة البيانات: أُنشئ سجل ملخص مشروع جديد لهذا الحساب.";
        feedbackPanel.hidden = true;
        reasoningPanel.hidden = true;
        input.value = "";
        return;
      }
      const confirmedPreviousFact = parseAyhemConfirmPreviousFactSave(prompt, shortTermTurns);
      if (confirmedPreviousFact) {
        if (typeof client.saveMemory !== "function") throw new Error("cloud_memory_save_unavailable");
        const saved = await client.saveMemory(confirmedPreviousFact, ["user-memory", "explicit-save", "identity"]);
        renderAyhemAssistantMessage(output, "تم تثبيت المعلومة في الذاكرة السحابية لهذا الحساب بعد التحقق من سجل المحادثة.\\n\\n" + saved.content, documentRef);
        scrollConversationToLatest();
        status.textContent = "تأكيد من قاعدة البيانات: تم حفظ المعلومة الشخصية في ذاكرة هذا الحساب.";
        feedbackPanel.hidden = true;
        reasoningPanel.hidden = true;
        input.value = "";
        return;
      }
      const confirmedPreviousFact = parseAyhemConfirmPreviousFactSave(prompt, shortTermTurns);
      if (confirmedPreviousFact) {
        if (typeof client.saveMemory !== "function") throw new Error("cloud_memory_save_unavailable");
        const saved = await client.saveMemory(confirmedPreviousFact, ["user-memory", "explicit-save", "identity"]);
        renderAyhemAssistantMessage(output, "تم تثبيت المعلومة في الذاكرة السحابية بعد تأكيدك.\\n\\n" + saved.content, documentRef);
        scrollConversationToLatest();
        status.textContent = "تأكيد من قاعدة البيانات: تم حفظ المعلومة الشخصية في ذاكرة هذا الحساب.";
        feedbackPanel.hidden = true;
        reasoningPanel.hidden = true;
        input.value = "";
        return;
      }
      const explicitMemory = parseAyhemExplicitMemorySave(prompt);
      if (explicitMemory) {
        if (typeof client.saveMemory !== "function") throw new Error("cloud_memory_save_unavailable");
        const saved = await client.saveMemory(explicitMemory);
        renderAyhemAssistantMessage(output, "تم حفظ المعلومة في الذاكرة السحابية بنجاح.\n\n" + saved.content, documentRef);
        scrollConversationToLatest();
        status.textContent = "تأكيد من قاعدة البيانات: أُنشئ سجل ذاكرة سحابي جديد لهذا الحساب.";
        feedbackPanel.hidden = true;
        reasoningPanel.hidden = true;
        input.value = "";
        return;
      }
      const reasoningPlan = createAyhemReasoningPlan(prompt);
      await showThinkingStage("٢/٥ — استرجاع الذاكرة والسياق المرتبط…");
      const previousLanguageTurn = [...shortTermTurns].reverse().find(turn => turn.role === "user");
      const previousLanguageProfile = previousLanguageTurn ? detectAyhemLanguage(previousLanguageTurn.content) : null;
      const languageProfile = detectAyhemLanguage(prompt, previousLanguageProfile);
      const languageContext = buildAyhemLanguageContext(languageProfile);
      const universalInstruction = buildAyhemUniversalInstructionPrompt({
        task: "Answer the user's current request accurately",
        language: languageProfile.language,
        dialect: languageProfile.dialect,
        context: "AYHEM conversational response",
        constraints: ["Do not overstate language or dialect confidence", "Protect private and sensitive data", "Ask one clarification only when necessary"],
        output: "natural language",
      });
      const reasoningContext = [
        languageContext,
        universalInstruction,
        buildAyhemReasoningContext(reasoningPlan),
        buildAyhemVerificationContext(prompt),
      ].filter(Boolean).join("\n\n");
      const localLearningContext = learning.getRelevantContext(prompt);
      const conversationHistory = shortTermTurns.slice(-8).map(turn => ({ role: turn.role, content: turn.content }));
      // Save durable user facts before remote inference so a provider quota/error
      // cannot discard the user's learning. Memory errors never block chat.
      if (automaticCorrection && lastAssistantPrompt && typeof client.saveMemory === "function") {
        try {
          await client.saveMemory("تصحيح المستخدم: " + automaticCorrection + "\nالسياق: " + lastAssistantPrompt, ["user-memory", "automatic-learning", "user-correction"]);
        } catch { /* keep the answer path available if cloud memory is temporarily offline */ }
      } else if (shouldAutoSaveAyhemMemory(prompt) && typeof client.saveMemory === "function") {
        try {
          await client.saveMemory(prompt, ["user-memory", "automatic-learning", "user-provided-fact"]);
        } catch { /* keep the answer path available if cloud memory is temporarily offline */ }
      }
      const result = await client.ask(prompt, reasoningContext, localLearningContext, conversationHistory);
      await showThinkingStage("٣/٥ — تحليل السياق ومراجعة المعلومات المسترجعة…");
      await showThinkingStage("٤/٥ — استشراف المطلوب والتحقق من ملاءمة الرد…");
      await showThinkingStage("٥/٥ — إعداد الإجابة النهائية…");
      reasoningBody.textContent = reasoningPlan.intent_label + "\n" + reasoningPlan.steps.map(step => step.id + ". " + step.title).join("\n") + "\nالمخاطر: " + reasoningPlan.risks.join("؛ ");
      reasoningPanel.hidden = true;
      const verification = verifyAyhemAnswer(prompt, result.output);
      const cleanOutput = cleanAyhemReply(result.output) || "تعذّر عرض ردّ المساعد. أعد المحاولة.";
      renderAyhemAssistantMessage(output, cleanOutput, documentRef);
      if (voiceModeEnabled && documentRef.defaultView?.speechSynthesis && typeof documentRef.defaultView.SpeechSynthesisUtterance === "function") {
        try {
          documentRef.defaultView.speechSynthesis.cancel();
          const utterance = new documentRef.defaultView.SpeechSynthesisUtterance(cleanOutput);
          utterance.lang = "ar-TN";
          utterance.onend = () => { if (voiceModeEnabled && speechRecognition && !sending) { try { speechRecognition.start(); } catch {} } };
          documentRef.defaultView.speechSynthesis.speak(utterance);
        } catch {}
      }
      scrollConversationToLatest();
      const providerLabel = result.provider === "groq" ? "Groq" : result.provider === "openai" ? "OpenAI" : "المزوّد";
      const safeMemoryErrorCode = typeof result.memoryReadErrorCode === "string"
        && /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(result.memoryReadErrorCode)
        ? result.memoryReadErrorCode
        : "MEMORY_READ_FAILED";
      const memoryLabel = result.memoryReadError
        ? " تعذر قراءة الذاكرة؛ أُكملت المحادثة دون سياق ذاكرة. رمز التشخيص: " + safeMemoryErrorCode + "."
        : result.memoryRecordsUsed
          ? " استُخدمت " + result.memoryRecordsUsed + " سجلات ذاكرة ذات صلة."
          : result.memorySharingDisabled
            ? " لم تُشارك الذاكرة مع مزوّد الذكاء الاصطناعي لأن الموافقة غير مفعّلة؛ بقيت خاصة بحسابك."
            : " لم يُعثر على سجلات ذاكرة ذات صلة.";
      shortTermTurns.push({ role: "user", content: prompt }, { role: "assistant", content: cleanOutput });
      if (shortTermTurns.length > 12) shortTermTurns.splice(0, shortTermTurns.length - 12);
      const routeLabel = result.routerInvoked
        ? "Router: " + (result.routingTier === "strong" ? "Strong" : result.routingTier === "fast" ? "Fast" : result.routingTier) + " → " + (result.model || "النموذج غير متاح")
        : "Router: لم يُستدعَ لهذا الرد.";
      const requestLabel = result.requestId ? "معرّف الطلب: " + result.requestId + "." : "معرّف الطلب غير متاح.";
      const memoryAuditLabel = result.memoryWriteStatus === "not_performed_by_gateway"
        ? "بوابة AI لا تحفظ الذاكرة طويلة الأمد؛ هذا لا يغطي عمليات الحفظ المنفصلة في الواجهة."
        : "حالة حفظ الذاكرة: غير متاحة في سجل البوابة.";
      const technicalLabel = result.requestId
        ? " " + providerLabel + " — " + routeLabel + " " + requestLabel + " " + memoryAuditLabel
        : "";
      status.textContent = "تم استلام الرد." + memoryLabel + technicalLabel;
      feedbackPanel.hidden = true; // Learning is automatic; no memory/learning controls are shown in chat.
      feedbackStatus.textContent = automaticCorrectionSaved
        ? "تعلّم أيهم التصحيح تلقائياً وحفظه محلياً."
        : localLearningContext ? "استُخدمت تصحيحات محلية سابقة ذات صلة." : "التعلّم المحلي جاهز لالتقاط التصحيحات الواضحة تلقائياً.";
      if (!automaticCorrectionSaved) lastAssistantPrompt = prompt;
      input.value = "";
    } catch (error) {
      feedbackPanel.hidden = true;
      reasoningPanel.hidden = true;
      output.textContent = String(error?.message || error || "حدث خطأ غير معروف.").slice(0, 500);
      const retryAfter = Number(error?.retryAfterSeconds);
      if (Number.isFinite(retryAfter) && retryAfter > 0) {
        const boundedRetry = Math.min(3600, Math.ceil(retryAfter));
        retryBlockedUntil = Date.now() + boundedRetry * 1000;
        if (retryTimer !== null) clearTimeout(retryTimer);
        send.disabled = true;
        retryTimer = setTimeout(() => {
          retryBlockedUntil = 0;
          retryTimer = null;
          if (!sending) send.disabled = false;
          status.textContent = "يمكنك المحاولة مجدداً.";
        }, boundedRetry * 1000);
      }
      status.textContent = "تعذّر إكمال الطلب. راجع الرسالة أعلاه قبل إعادة المحاولة.";
    } finally {
      sending = false;
      send.disabled = Date.now() < retryBlockedUntil;
      scrollConversationToLatest();
    }
  };

  const resizeComposer = () => {
    // Lightweight test doubles and non-browser mounts may not expose CSSStyleDeclaration.
    if (!input.style) return;
    input.style.height = "auto";
    const view = documentRef.defaultView;
    const viewportHeight = view?.visualViewport?.height || view?.innerHeight || 800;
    const max = Math.max(96, Math.round(viewportHeight * 0.24));
    input.style.height = Math.min(Math.max(input.scrollHeight, 52), max) + "px";
    input.style.overflowY = input.scrollHeight > max ? "auto" : "hidden";
    scrollConversationToLatest();
  };
  input.addEventListener("input", resizeComposer);
  input.addEventListener("focus", () => {
    const view = documentRef.defaultView;
    if (typeof view?.requestAnimationFrame === "function") {
      view.requestAnimationFrame(() => {
        resizeComposer();
        scrollConversationToLatest();
      });
    }
  });
  documentRef.defaultView?.visualViewport?.addEventListener("resize", () => {
    resizeComposer();
    scrollConversationToLatest();
  }, { passive: true });
  resizeComposer();
  if (typeof send.setAttribute === "function") send.setAttribute("aria-label", "إرسال الرسالة");
  send.addEventListener("click", handleSend);
  const stopVoiceMode = () => {
    voiceModeEnabled = false;
    voiceButton?.classList.remove("is-active");
    voiceButton?.setAttribute("aria-label", "بدء المحادثة الصوتية");
    voiceButton?.setAttribute("title", "محادثة صوتية");
    try { speechRecognition?.stop(); } catch {}
    try { documentRef.defaultView?.speechSynthesis?.cancel(); } catch {}
  };
  voiceButton?.addEventListener("click", () => {
    if (voiceModeEnabled) { stopVoiceMode(); status.textContent = "تم إيقاف المحادثة الصوتية."; return; }
    const view = documentRef.defaultView;
    const SpeechRecognition = view?.SpeechRecognition || view?.webkitSpeechRecognition;
    if (!SpeechRecognition || !view?.speechSynthesis) {
      status.textContent = "الصوت غير مدعوم في هذا المتصفح. جرّب متصفح Chrome.";
      return;
    }
    try {
      speechRecognition = new SpeechRecognition();
      speechRecognition.lang = "ar-TN";
      speechRecognition.continuous = false;
      speechRecognition.interimResults = false;
      speechRecognition.onresult = event => {
        const transcript = String(event.results?.[0]?.[0]?.transcript || "").trim();
        if (!transcript) return;
        input.value = transcript;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        handleSend();
      };
      speechRecognition.onerror = event => {
        status.textContent = event.error === "not-allowed" ? "اسمح للميكروفون من إعدادات المتصفح." : "تعذر التقاط الصوت. حاول مجدداً.";
        if (event.error === "not-allowed") stopVoiceMode();
      };
      speechRecognition.onend = () => {
        if (voiceModeEnabled && !sending && !view.speechSynthesis?.speaking) {
          try { speechRecognition.start(); } catch {}
        }
      };
      voiceModeEnabled = true;
      voiceButton.classList.add("is-active");
      voiceButton.setAttribute("aria-label", "إيقاف المحادثة الصوتية");
      voiceButton.setAttribute("title", "إيقاف الصوت");
      status.textContent = "استمع إليك أيهم… تحدث الآن.";
      speechRecognition.start();
    } catch {
      stopVoiceMode();
      status.textContent = "تعذر تشغيل الميكروفون. تحقق من إذن الصوت.";
    }
  });
  input.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!sending) handleSend();
    }
  });
  if (typeof window !== "undefined") window.__AYHEM_AI_UI_MOUNTED = true;
  status.textContent = "تم تحميل واجهة AI. جارٍ تهيئة جلسة Supabase...";
  output.textContent = "";

  try {
    client = await withTimeout(clientFactory({ documentRef }), "supabase_client_init", 12000);
    if (typeof client.onAuthStateChange === "function") {
      client.onAuthStateChange((_event, session) => renderAuth(Boolean(session?.access_token), session?.user?.id));
    }
    const health = await withTimeout(client.health(), "supabase_session_check", 10000);
    initialized = true;
    renderAuth(health.ready === true, health.session?.user?.id);
    return Object.freeze({ state: authenticated ? "authenticated" : "not-authenticated" });
  } catch (error) {
    initialized = false;
    authenticated = false;
    initializationError = String(error?.message || error).slice(0, 180);
    send.disabled = false;
    status.textContent = "تعذر تهيئة اتصال AYHEM/Supabase: " + initializationError;
    output.textContent = "واجهة الإرسال محمّلة، لكن خدمة المصادقة لم تتهيأ. تحقق من اتصال الشبكة ثم أعد تحميل الصفحة.";
    return Object.freeze({ state: "offline" });
  }
}

if (typeof document !== "undefined") {
  mountAyhemAIUI().catch(error => {
    const status = document.getElementById("aiConnectionStatus");
    const output = document.getElementById("aiOutput");
    if (status) status.textContent = "تعذر تركيب واجهة AI: " + String(error?.message || error).slice(0, 160);
    if (output) output.textContent = "أعد تحميل الصفحة بعد اكتمال التحديث.";
  });
}
