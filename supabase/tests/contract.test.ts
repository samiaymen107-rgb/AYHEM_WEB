// Contract-level security regression tests for AYHEM's Supabase integrations.
// These tests inspect source invariants only; they do not call Supabase, Groq, or TinyFish.
const read = (path: string) => Deno.readTextFile(path);

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function includes(source: string, fragment: string, message: string) {
  assert(source.includes(fragment), message);
}

Deno.test("AYHEM signup: exposes email registration with password confirmation and verification redirect", async () => {
  const auth = await read("integrations/supabase/ayhem-supabase-auth.js");
  const ui = await read("integrations/supabase/ayhem-auth-ui.js");
  const html = await read("index.html");
  includes(auth, "auth.signUp({", "Account creation must use Supabase Auth signUp");
  includes(auth, "emailRedirectTo: redirectTo, ...(captchaToken ? { captchaToken } : {})", "Signup must return email confirmation and CAPTCHA token to Supabase Auth");
  includes(ui, "password.length < 8", "Signup must enforce a minimum password length");
  includes(ui, "password !== confirmation", "Signup must verify the confirmation password");
  includes(ui, "await signUpAyhem(email, password, captchaToken)", "Signup UI must call the Supabase Auth adapter with the CAPTCHA token");
  includes(ui, "signupMode = false;", "After signup email is sent, the UI must return to login mode");
  includes(ui, "if (signupConfirmWrap) signupConfirmWrap.hidden = true;", "Signup confirmation must be hidden after email is sent");
  includes(ui, 'textContent = "تسجيل الدخول"', "After signup email is sent, the submit action must be login");
  includes(html, 'id="authToggleMode"', "Account page must expose a signup mode toggle");
  includes(html, 'id="authSignupConfirmPassword"', "Signup must expose password confirmation");
});

Deno.test("AYHEM password recovery: throttles reset emails and reports password updates accurately", async () => {
  const auth = await read("integrations/supabase/ayhem-auth-ui.js");
  includes(auth, "const RECOVERY_REQUEST_COOLDOWN_MS = 30 * 60 * 1000", "Password reset requests must have a 30-minute client cooldown");
  includes(auth, "function getRecoveryCooldownRemaining(email, now = Date.now())", "Cooldown must be checked per normalized email identity");
  includes(auth, "if (recoveryRequestInFlight) return;", "Concurrent reset clicks in the same page must be ignored");
  includes(auth, "setRecoveryAttemptTimestamp(email, attemptTimestamp)", "Reset attempt must be recorded before awaiting the network request");
  includes(auth, "const rateLimited = error?.status === 429", "Rate-limit failures must retain the cooldown");
  includes(auth, "await client.auth.updateUser({ password })", "Password reset must continue using the authenticated Supabase updateUser flow");
  includes(auth, "تم تحديث كلمة المرور بنجاح، لكن تعذر إنهاء الجلسة تلقائياً", "Sign-out failure must not be misreported as a password update failure");
  includes(auth, "renderSession(session)", "The UI must restore the actual session state if sign-out fails");
});

Deno.test("AI gateway: requires bearer authentication and POST", async () => {
  const source = await read("supabase/functions/ayhem-openai-chat/index.ts");
  includes(source, 'req.method !== "POST"', "AI gateway must reject non-POST requests");
  includes(source, 'authorization.startsWith("Bearer ")', "AI gateway must require bearer authentication");
  includes(source, "message.length > 6000", "AI gateway message size limit must remain enforced");
});

Deno.test("AI gateway: bounds memory context and does not auto-fallback to paid OpenAI", async () => {
  const source = await read("supabase/functions/ayhem-openai-chat/index.ts");
  includes(source, 'body.memory_sharing_consent === true', "AI memory context must require explicit per-request consent");
  includes(source, 'typeof body.reasoning_context === "string"', "Non-personal reasoning context must be accepted independently of memory consent");
  includes(source, "body.reasoning_context.slice(0, 4000)", "Reasoning context must remain bounded");
  includes(source, "if (reasoningContext) contextSections.push(", "Reasoning context must be included independently of private memory");
  includes(source, "if (approvedPrivateContext) contextSections.push(", "Private context must remain a separate consent-gated section");
  includes(source, 'memorySharingConsent && typeof body.memory_context === "string"',
    "Cloud memory context must be accepted only with explicit consent and a string payload");
  includes(source, "body.memory_context.slice(0, 10000)", "AI memory context must remain bounded");
  includes(source, 'memorySharingConsent && typeof body.local_learning_context === "string"',
    "Local learning context must be accepted only with explicit consent and a string payload");
  includes(source, "body.local_learning_context.slice(0, 4000)", "Local learning context must remain bounded");
  includes(source, "if (response.status === 429)", "Groq rate-limit handling must remain explicit");
  includes(source, "لم يتم التحويل تلقائياً إلى OpenAI", "Groq quota failure must not trigger paid fallback");
  assert(!source.includes("openaiReply("), "AI gateway must not contain an active OpenAI provider implementation");
  includes(source, "const provider = groqKey ? \"groq\" : null", "Only Groq may be selected in zero-cost mode");
  includes(source, "لم يتم استدعاء أي مزوّد مدفوع", "Missing Groq must fail closed without paid fallback");
});


Deno.test("AI gateway: emits privacy-safe request tracing without persisting memory", async () => {
  const source = await read("supabase/functions/ayhem-openai-chat/index.ts");
  includes(source, "crypto.randomUUID()", "Each accepted AI request must receive a unique trace ID");
  includes(source, '"X-AYHEM-Request-ID": requestId', "Trace ID must be returned in a response header");
  includes(source, 'event: "ayhem.ai.request"', "Gateway must emit structured request audit events");
  includes(source, "router_invoked: true", "Successful model inference must record router invocation");
  includes(source, "memory_context_included: memoryContextIncluded", "Audit must record only whether private context was included");
  includes(source, 'memory_write_status: "not_performed_by_gateway"', "Gateway must explicitly state that it does not persist long-term memory");
  assert(!source.includes("console.info(message"), "Audit logs must not include raw user messages");
  assert(!source.includes("console.info(input"), "Audit logs must not include composed prompts or memory contents");
});

Deno.test("TinyFish runner: hard-disabled server-side in zero-cost mode", async () => {
  const source = await read("supabase/functions/ayhem-tinyfish-run/index.ts");
  includes(source, "zero_cost_policy", "TinyFish runner must identify the zero-cost policy");
  includes(source, "tinyfish_disabled_no_topups", "TinyFish runner must reject paid automation");
  assert(!source.includes("agent.tinyfish.ai/v1/automation/run"), "TinyFish runner must not call the paid automation endpoint");
  assert(!source.includes("TINYFISH_API_KEY"), "Disabled runner must not read or use the TinyFish API key");
});

Deno.test("TinyFish health: is read-only and authenticated", async () => {
  const source = await read("supabase/functions/ayhem-tinyfish-health/index.ts");
  includes(source, 'req.method !== "GET"', "TinyFish health endpoint must remain GET-only");
  includes(source, 'authorization.startsWith("Bearer ")', "TinyFish health endpoint must require bearer authentication");
  includes(source, 'Deno.env.get("TINYFISH_API_KEY")', "TinyFish key must be read from server environment");
});

Deno.test("Cloud memory adapter: requires a session and canonical record ID", async () => {
  const source = await read("integrations/supabase/ayhem-remote-memory-core.js");
  const adapter = await read("integrations/supabase/ayhem-remote-memory.js");
  includes(source, 'typeof record.id !== "string" || !record.id', "Memory writes must require a canonical ID");
  includes(source, "if (!session?.user?.id)", "Memory writes must require an authenticated user session");
  includes(source, '.from("ayhem_memories")', "Memory adapter must use the intended table");
  includes(adapter, "getAyhemSession", "Production adapter must use the authenticated Supabase session");
  includes(source, '.order("created_at", { ascending: false })', "Memory listing must remain newest-first");
  includes(source, "Math.min(500, Math.max(1", "Memory listing limit must remain bounded");
  includes(source, "async verifyIsolation()", "Memory adapter must expose the read-only isolation diagnostic");
  includes(source, "client.auth.getUser()", "Isolation diagnostic must verify identity with the Auth server");
  includes(source, '.select("id", { count: "exact", head: true })', "Isolation diagnostic must use count-only head queries");
  includes(source, '.neq("owner_id", user.id)', "Isolation diagnostic must test visibility of foreign-owned rows");
  assert(!/^\s{4}(?:update|delete)\s*\(/m.test(source), "Memory adapter must not expose update/delete methods");
});

Deno.test("Cloud memory UI: round-trip verification must not mutate prior records", async () => {
  const source = await read("integrations/supabase/ayhem-memory-ui.js");
  includes(source, "store.append(", "Round-trip test must append a separate test record");
  includes(source, "store.list({ limit: 100 })", "Round-trip test must read back saved records");
  includes(source, "restored.metadata?.canonical_id === canonicalId", "Round-trip test must verify canonical ID");
  includes(source, "evidence_level: restored.evidence_level", "Round-trip output must preserve evidence classification");
  includes(source, "memoryIsolationBtn", "Cloud memory UI must expose the authenticated isolation diagnostic");
  includes(source, "createAyhemRemoteMemoryStore().verifyIsolation()", "Cloud memory UI must invoke the read-only isolation diagnostic");
  assert(!/\.from\(["']ayhem_memories["']\)\s*\.update\(/.test(source), "Memory UI must not update prior memory records");
  assert(!/\.from\(["']ayhem_memories["']\)\s*\.delete\(/.test(source), "Memory UI must not delete prior memory records");
});


Deno.test("TinyFish UI: zero-cost mode blocks all paid activity locally", async () => {
  const source = await read("integrations/supabase/ayhem-tinyfish-ui.js");
  includes(source, "وضع الاكتفاء الذاتي المجاني مفعّل", "TinyFish UI must disclose zero-cost mode");
  includes(source, "submit.disabled = true", "TinyFish task submit must be disabled");
  includes(source, "healthButton.hidden = true", "Wallet polling/check UI must be hidden");
  assert(!source.includes("functions.invoke"), "TinyFish UI must not call any Edge Function");
  assert(!source.includes("agent.tinyfish.ai"), "TinyFish UI must not contact TinyFish directly");
});


Deno.test("AYHEM rate-limit migration: private atomic per-user quota contract", async () => {
  const sql = await read("supabase/migrations/202611260001_ayhem_user_rate_limit.sql");
  includes(sql, "user_id uuid primary key references auth.users(id) on delete cascade", "Quota row must be keyed to an Auth user");
  includes(sql, "enable row level security", "Quota table must have RLS enabled");
  includes(sql, "revoke all on table public.ayhem_rate_limit_windows from anon, authenticated, public", "Clients must not access quota rows directly");
  includes(sql, "v_user_id := auth.uid()", "RPC must derive identity from verified JWT context");
  includes(sql, "v_limit constant integer := 20", "Request limit must be fixed server-side");
  includes(sql, "v_window_seconds constant integer := 60", "Window duration must be fixed server-side");
  assert(!/p_limit|p_window_seconds/i.test(sql), "RPC must not accept caller-controlled quota configuration");
  assert(!/p_user_id|user_id\s+uuid\s*,/i.test(sql), "RPC must not accept a caller-selected user ID");
  includes(sql, "security definer", "Atomic quota RPC must run with controlled owner privileges");
  includes(sql, "set search_path = ''", "Security-definer RPC must pin an empty search path");
  includes(sql, "on conflict (user_id) do update", "Quota increments must be atomic under concurrency");
  includes(sql, "least(current_window.request_count + 1, v_limit + 1)", "Denied requests must not grow counters without bound");
  includes(sql, "pg_catalog.clock_timestamp()", "Quota window must use a wall-clock timestamp rather than transaction start time");
  includes(sql, "pg_catalog.date_part('epoch', v_now)", "Fixed-window calculation must be explicit and schema-qualified");
  assert(!/execute\s+on\s+function[^;]+\s+to\s+public/i.test(sql), "Quota RPC must not grant execution to PUBLIC");
  includes(sql, "grant execute on function public.ayhem_consume_rate_limit() to authenticated", "Only authenticated users may consume quota");
  includes(sql, "revoke all on function public.ayhem_consume_rate_limit() from public, anon", "Public and anonymous callers must not execute quota RPC");
});


Deno.test("AYHEM rate-limit runtime: remote inference is quota-checked and deterministic local replies bypass quota", async () => {
  const source = await read("supabase/functions/ayhem-openai-chat/index.ts");
  includes(source, "consumeRateLimit(authorization, dependencies)", "AI handler must consume the per-user quota");
  includes(source, "const coreReply = getAyhemCoreReply(message)", "Deterministic local replies must be identified before remote quota accounting");
  assert(source.indexOf("const coreReply = getAyhemCoreReply(message)") < source.indexOf("consumeRateLimit(authorization, dependencies)"), "Local deterministic replies must bypass the remote-model quota");
  includes(source, "/rest/v1/rpc/ayhem_consume_rate_limit", "AI handler must call the dedicated quota RPC");
  includes(source, '"apikey": apiKey', "RPC must use a publishable/anon API key");
  includes(source, '"Authorization": authorization', "RPC must forward the caller JWT");
  includes(source, ' }, 429, { "Retry-After": String(quota.retryAfter) })', "Quota denial must return 429 with Retry-After");
  includes(source, ' }, 503);', "Quota accounting failures must fail closed");
  assert(!source.includes("p_limit") && !source.includes("p_window_seconds"), "Edge Function must not send caller-configurable quota values");
  assert(!source.includes("SUPABASE_SERVICE_ROLE_KEY"), "Rate-limit RPC must never use a service-role key");
});


Deno.test("AYHEM private file library: plain text preview and knowledge capture are local and bounded", async () => {
  const source = await read("integrations/supabase/ayhem-file-library.js");
  includes(source, "isPlainTextFile(item)", "Only plain text and CSV files should expose the local text preview");
  includes(source, ".storage.from(BUCKET).download(item.file_path)", "Text preview must download through the authenticated private bucket");
  includes(source, 'item.file_path.startsWith(session.user.id + "/")', "Text preview must verify the current user's object path");
  includes(source, "data.size > 1024 * 1024", "Local preview must enforce a 1 MiB processing limit");
  includes(source, "rawText.slice(0, 20000)", "Local preview must cap displayed text");
  includes(source, "preview.textContent = rawText.slice(0, 20000)", "Extracted text must be rendered as text, not HTML");
  includes(source, "captureExtractedKnowledge({ text: rawText", "Text preview must save extracted text to the private knowledge bank");
  includes(source, "تمت قراءة النص وحفظ نسخة منه في بنك معلومات حسابك الخاص", "Text preview must report successful private knowledge capture");
  assert(!source.includes("functions.invoke"), "Local text preview must not call an AI or external function");
  assert(!source.includes("fetch("), "Local text preview must not make a separate network request outside the authenticated storage client");
});

Deno.test("AYHEM private file library: per-user private bucket and additive upload flow", async () => {
  const sql = await read("supabase/migrations/202611260002_ayhem_private_file_library.sql");
  const moduleSource = await read("integrations/supabase/ayhem-file-library.js");
  const html = await read("index.html");
  includes(sql, "'ayhem-private-library'", "File library must use its dedicated bucket");
  includes(sql, "false", "File library bucket must be private");
  includes(sql, "10485760", "File library must cap each file at 10 MiB");
  includes(sql, "storage.foldername(name))[1] = (select auth.uid()::text)", "Storage policies must isolate each user's folder");
  includes(sql, "for select to authenticated", "Only authenticated owners may read their objects");
  includes(sql, "for insert to authenticated", "Only authenticated owners may upload objects");
  assert(!/for\s+(?:delete|update)/i.test(sql), "Initial file library must not add delete or overwrite permissions");
  includes(moduleSource, 'from("ayhem_documents")', "File library must register metadata in the existing document table");
  includes(moduleSource, '.storage.from(BUCKET).upload(', "File library must upload into the private bucket");
  includes(moduleSource, "createSignedUrl(", "File access must use short-lived signed URLs");
  includes(moduleSource, "MAX_FILE_BYTES = 10 * 1024 * 1024", "Client must enforce the 10 MiB per-file limit");
  includes(moduleSource, "getAyhemSession()", "File upload must require an authenticated session");
  assert(!/\.from\(["']ayhem_documents["']\)\s*\.delete\(/.test(moduleSource), "File library must not delete existing document metadata");
  assert(!/\.storage\.from\(BUCKET\)\.remove\(/.test(moduleSource), "File library must not remove stored files");
  includes(html, 'id="ayhemFileInput"', "Memory screen must expose the file picker");
  includes(html, 'id="ayhemFileUpload"', "Memory screen must expose the upload action");
  includes(html, 'src="./integrations/supabase/ayhem-file-library.js', "Memory screen must load the file library module");
});

Deno.test("AYHEM private file library: PDF and DOCX extraction is bounded and client-side", async () => {
  const parser = await read("integrations/supabase/ayhem-document-extract.js");
  const library = await read("integrations/supabase/ayhem-file-library.js");
  includes(library, "isPdfDocxFile(item)", "Only PDF and DOCX files should expose document preview");
  includes(library, "previewDocumentFile(item, row, documentButton)", "Document preview must use the local parser");
  includes(library, 'item.file_path?.startsWith(session.user.id + "/")', "Document preview must verify the authenticated user storage path");
  includes(parser, "file.arrayBuffer()", "Document bytes must be read in the browser");
  includes(parser, "file.size > 5 * 1024 * 1024", "Local document extraction must enforce a 5 MiB limit");
  includes(parser, "MAX_PDF_PAGES = 25", "PDF extraction must be capped at 25 pages");
  includes(parser, "MAX_TEXT_CHARS = 20000", "Extracted text must be bounded");
  includes(parser, "isEvalSupported: false", "PDF parsing must disable PDF JavaScript evaluation");
  includes(parser, "mammoth.extractRawText({ arrayBuffer: buffer })", "DOCX extraction must return raw text");
  includes(parser, "PDFJS_VERSION = \"6.5.438\"", "PDF.js dependency version must be pinned");
  includes(parser, "MAMMOTH_VERSION = \"1.9.1\"", "Mammoth dependency version must be pinned");
  assert(!parser.includes("fetch("), "Parser must not send document bytes using fetch");
  assert(!parser.includes("functions.invoke"), "Parser must not invoke an AI or server parser");
});

Deno.test("AYHEM private file library: local image preview stays private and bounded", async () => {
  const source = await read("integrations/supabase/ayhem-file-library.js");
  includes(source, "isImageFile(item)", "Only supported image files should expose image preview");
  includes(source, "previewImageFile(item, row, imageButton)", "Image preview must use the local image renderer");
  includes(source, 'item.file_path?.startsWith(session.user.id + "/")', "Image preview must verify the current user's storage path");
  includes(source, "data.size > 5 * 1024 * 1024", "Image preview must enforce a 5 MiB limit");
  includes(source, "URL.createObjectURL(data)", "Image preview must use a local object URL");
  includes(source, "URL.revokeObjectURL(objectUrl)", "Image preview must release local object URLs");
  includes(source, '["image/jpeg", "image/png", "image/webp", "image/gif"]', "Only raster image MIME types should be previewed");
  assert(!source.includes("functions.invoke"), "Image preview must not send images to an AI or server function");
});


Deno.test("AYHEM private file library: Arabic image OCR is local, opt-in, and bounded", async () => {
  const source = await read("integrations/supabase/ayhem-file-library.js");
  includes(source, "recognizeImageText(item, row, ocrButton)", "Image OCR must require an explicit user action");
  includes(source, 'item.file_path?.startsWith(session.user.id + "/")', "OCR must verify the authenticated user's object path");
  includes(source, 'data.size > 5 * 1024 * 1024', "OCR must enforce the 5 MiB file limit");
  includes(source, "pixels > 15000000", "OCR must enforce a 15 megapixel limit");
  includes(source, 'createWorker(languages.join("+"), 1', "OCR must use the selected multilingual language models");
  includes(source, "worker.recognize(data)", "OCR must process the downloaded image in the browser");
  includes(source, "await worker.terminate()", "OCR worker must be terminated after processing");
  includes(source, "output.textContent = extracted.slice(0, 12000)", "OCR output must be bounded and rendered as text");
  includes(source, "captureExtractedKnowledge({ text: extracted", "OCR output must be persisted in the private knowledge bank");
  assert(!source.includes("functions.invoke"), "OCR must not invoke an AI or server function");
});


Deno.test("AYHEM knowledge capture: multilingual extracted content is private, append-only, and deduplicated", async () => {
  const source = await read("integrations/supabase/ayhem-knowledge-capture.js");
  const library = await read("integrations/supabase/ayhem-file-library.js");
  includes(library, "createWorker(languages.join(\"+\"), 1", "Image OCR must use user-selected Tesseract language models");
  includes(library, "function getOcrLanguages()", "OCR must validate the selected language codes");
  includes(source, '.from("ayhem_memories")', "Extracted content must be saved into the existing private knowledge bank");
  includes(source, '.eq("owner_id", userId)', "Deduplication lookup must be scoped to the authenticated owner");
  includes(source, 'sourceFilePath.startsWith(userId + "/")', "Capture must reject files outside the current user's private path");
  includes(source, 'external_id: externalId', "Capture must use a stable source/content identity to avoid duplicates");
  includes(source, 'evidence_level: "unverified"', "Machine-extracted content must not be represented as verified fact");
  includes(source, "content_sha256: digest", "Capture metadata must retain a content integrity fingerprint");
  includes(source, "original_file_preserved: true", "Capture must preserve the original file");
  includes(source, "ai_provider_used_for_extraction: false", "Capture must disclose local extraction");
  includes(source, "languages.filter(code => typeof code === \"string\" && /^[a-z0-9_]{2,12}$/.test(code))", "Capture must preserve any valid Tesseract language code");
  assert(!source.includes('.from("ayhem_memories").delete('), "Knowledge capture must not delete existing memories");
  assert(!source.includes("functions.invoke") && !source.includes("fetch("), "Knowledge capture must not transmit extracted text to an external parser or AI gateway");
});


Deno.test("AYHEM private knowledge: AI sharing stays disabled by default while private memory remains owner-scoped", async () => {
  const library = await read("integrations/supabase/ayhem-file-library.js");
  const ai = await read("integrations/ai-network/ayhem-ai-ui.js");
  const html = await read("index.html");
  includes(library, "createWorker(languages.join(\"+\")", "OCR must use all user-selected Tesseract languages");
  includes(library, "codes.length > 10", "OCR must cap the number of language models loaded in one operation");
  includes(html, 'value="ara+fra+eng"', "Arabic, French, and English must be the default language selection");
  includes(ai, "const allowMemorySharing = false;", "Private memory must not be shared with the AI provider by default");
  includes(ai, "const records = await memoryStore.list({ limit: 100 });", "The authenticated user's private memory remains available to the app");
  includes(ai, 'memory_context: allowMemorySharing ? memoryContext : ""', "Private memory context must be omitted from the provider payload without consent");
  includes(ai, 'project_summary_context: allowMemorySharing ? projectSummaryContext : ""', "Project memory must be omitted from the provider payload without consent");
  includes(ai, 'local_learning_context: allowMemorySharing ? localLearningContext : ""', "Local learned corrections must be omitted without consent");
  includes(ai, "memory_sharing_consent: allowMemorySharing,", "The gateway must receive the closed consent state");
  assert(!html.includes("ayhemUseKnowledgeInAI"), "The chat UI must not expose a hidden memory consent control");
  assert(!html.includes("استخدام ذاكرتي في الإجابات"), "The chat UI must not display a memory toggle");
  assert(!ai.includes('getElementById("ayhemUseKnowledgeInAI")'), "Memory activation must not depend on an unverified UI control");
  assert(!ai.includes('startsWith("ayhem-private-file-library")'), "Private memory classes remain available to the account memory bank");
});

Deno.test("AYHEM private knowledge bank: authenticated users can search saved knowledge", async () => {
  const ui = await read("integrations/supabase/ayhem-memory-ui.js");
  const html = await read("index.html");
  includes(ui, "async function searchCloudMemory()", "The knowledge bank must provide search");
  includes(ui, "createAyhemRemoteMemoryStore().list({ limit: 500 })", "Search must use the authenticated owner-scoped memory adapter");
  includes(html, 'id="memorySearchInput"', "The UI must expose a private knowledge search field");
  includes(html, 'id="memorySearchBtn"', "The UI must expose a private knowledge search action");
});


Deno.test("AYHEM scanned PDF OCR: local bounded page rendering and private provenance", async () => {
  const library = await read("integrations/supabase/ayhem-file-library.js");
  const capture = await read("integrations/supabase/ayhem-knowledge-capture.js");
  includes(library, "async function recognizeScannedPdfText", "Scanned PDFs must have an explicit OCR action");
  includes(library, 'pdfjs.getDocument({ data: new Uint8Array(await data.arrayBuffer()), isEvalSupported: false })', "PDF bytes must be parsed locally with PDF.js and JavaScript evaluation disabled");
  includes(library, "const pageLimit = Math.min(pdf.numPages, 5)", "Scanned PDF OCR must be capped at five pages per operation");
  includes(library, "canvas.width * canvas.height > 4000000", "Rendered page pixels must be bounded");
  includes(library, "worker.recognize(canvas)", "Rendered PDF pages must be processed by local Tesseract OCR");
  includes(library, 'extractionMethod: "pdf-page-ocr"', "Scanned PDF capture must identify its extraction method");
  includes(library, "pages: processedPages", "Scanned PDF capture must retain processed page numbers");
  includes(capture, "source_page_numbers:", "Knowledge records must preserve source page provenance");
  includes(capture, "original_file_preserved: true", "Scanned PDF OCR must preserve the original file");
  assert(!library.includes("functions.invoke"), "Scanned PDF OCR must not call an AI/server parser");
});

Deno.test("AYHEM native Android: provider memory sharing is disabled by default and memory deletion requires confirmation", async () => {
  const source = await read("native-android/app/src/main/java/tn/ayhem/ai/MainActivity.kt");
  includes(source, "val allowMemorySharing = false", "Android must keep provider memory sharing disabled by default");
  includes(source, "if (allowMemorySharing)", "Android must attach memory context only when sharing is explicitly enabled");
  includes(source, '.put("memory_sharing_consent", memorySharingConsent)', "Android must pass explicit consent to the server gateway");
  assert(!source.includes("onMemorySharingChange"), "Android must not expose a memory-sharing toggle");
  assert(!source.includes("Checkbox(checked = allowMemorySharing"), "Android memory toggle must remain hidden");
  includes(source, "pendingDeleteId?.let", "Android deletion must be gated by a confirmation dialog");
  includes(source, "AlertDialog(", "Android deletion confirmation must be visible");
  includes(source, "onClick = { pendingDeleteId = item.id }", "Tapping delete must request confirmation rather than delete immediately");
  includes(source, "onDelete(id)", "Deletion must occur only from the explicit confirmation action");
});


Deno.test("Browser consumers share one Supabase Auth module instance", async () => {
  const consumers = [
    "AYHEM_MASTER_ORCHESTRATOR.js",
    "integrations/supabase/ayhem-auth-ui.js",
    "integrations/supabase/ayhem-account-deletion.js",
    "integrations/supabase/ayhem-file-library.js",
    "integrations/supabase/ayhem-knowledge-capture.js",
    "integrations/supabase/ayhem-memory-ui.js",
    "integrations/supabase/ayhem-remote-memory.js",
    "integrations/supabase/ayhem-federation-sync.js",
    "integrations/supabase/ayhem-federation-ui.js",
    "integrations/ai-network/ayhem-ai-ui.js",
  ];
  for (const path of consumers) {
    const source = await read(path);
    includes(source, "ayhem-supabase-auth.js?v=20261129-signup1", path + " must use the canonical Supabase Auth module URL");
    assert(!source.includes("ayhem-supabase-auth.js?v=20261124-2"), path + " must not load a second Supabase Auth module instance");
  }
});

Deno.test("AI gateway: two-tier router and three-layer memory contracts", async () => {
  const source = await read("supabase/functions/ayhem-openai-chat/index.ts");
  const router = await read("integrations/ai-network/ayhem-model-router.js");
  const memory = await read("integrations/ai-network/ayhem-memory-context.js");
  includes(router, "openai/gpt-oss-20b", "Fast tier must default to Groq GPT-OSS 20B");
  includes(router, "openai/gpt-oss-120b", "Strong tier must default to Groq GPT-OSS 120B");
  includes(source, "selectAyhemModel(message", "Gateway must select a model from the server-side router");
  includes(source, "body.short_term_context.slice(0, 3000)", "Session memory must be bounded");
  includes(source, "normalizeConversationHistory(body.conversation_history)", "Gateway must normalize role-based conversation history");
  includes(source, "value.slice(-8)", "Gateway must cap prior conversation to the latest eight turns");
  includes(source, "...conversationHistory", "Groq chat request must preserve previous user and assistant roles");
  includes(source, "body.project_summary_context.slice(0, 3000)", "Project summary must be bounded");
  includes(source, "memorySharingConsent && typeof body.project_summary_context === \"string\"", "Project summary must require explicit memory consent");
  includes(memory, "project-summary", "Project summary must require an explicit record tag");
  includes(memory, "buildAyhemShortTermContext", "Short-term memory builder must be available");
  includes(await read("integrations/ai-network/ayhem-ai-ui.js"), "if (nextUserId !== activeMemoryUserId) shortTermTurns.length = 0", "Session memory must be cleared when the authenticated user changes");
  includes(await read("integrations/ai-network/ayhem-ai-ui.js"), "conversation_history: Array.isArray(conversationHistory)", "Web chat must send bounded role-based conversation history");
});


Deno.test("Cloud memory: anonymous role has no table privileges", async () => {
  const migration = await read("supabase/migrations/20261206001935_harden_ayhem_memories_anon_privileges.sql");
  includes(migration, "REVOKE ALL PRIVILEGES ON TABLE public.ayhem_memories FROM anon", "Anonymous role must have no direct cloud-memory table privileges");
  includes(migration, "authenticated access remains constrained by RLS owner policies", "Authenticated memory access must remain owner-scoped by RLS");
});


Deno.test("AYHEM leaked-password screening: every browser signup surface uses the shared fail-closed check", async () => {
  const checker = await read("integrations/supabase/pwned-passwords.js");
  const mainAuth = await read("integrations/supabase/ayhem-auth-ui.js");
  const social = await read("prototypes/ayhem-social-network/live.html");
  includes(mainAuth, "await assertPasswordNotPwned(password)", "Main signup and recovery flows must check passwords before sending them to Supabase Auth");
  includes(social, 'from "../../integrations/supabase/pwned-passwords.js"', "Social prototype must reuse the shared leaked-password checker");
  includes(social, "await assertPasswordNotPwned(password)", "Social prototype signup must reject known breached passwords before account creation");
  includes(checker, "body = await response.text()", "HIBP response body must be read while the request timeout is active");
  includes(checker, "clearTimeout(timeout)", "HIBP timeout must always be cleared after request and body processing");
  includes(checker, "throw new Error(\"PASSWORD_CHECK_UNAVAILABLE\")", "Unavailable breach checks must fail closed");
});


Deno.test("AYHEM Auth: Turnstile CAPTCHA token is wired to every browser Auth entry point", async () => {
  const config = await read("integrations/supabase/public-config.js");
  const captcha = await read("integrations/supabase/ayhem-turnstile.js");
  const adapter = await read("integrations/supabase/ayhem-supabase-auth.js");
  const authUi = await read("integrations/supabase/ayhem-auth-ui.js");
  const html = await read("index.html");
  const social = await read("prototypes/ayhem-social-network/live.html");
  includes(config, "turnstileSiteKey", "Only the public Turnstile site key may be configured in browser settings");
  includes(captcha, "CAPTCHA_REQUIRED", "Enabled CAPTCHA must fail closed when no challenge token is available");
  includes(adapter, "...(captchaToken ? { captchaToken } : {})", "Signup and password sign-in must pass CAPTCHA tokens to Supabase Auth");
  includes(authUi, "resetPasswordForEmail(email, { redirectTo, ...(captchaToken ? { captchaToken } : {}) })", "Password-reset requests must pass the CAPTCHA token");
  includes(html, 'id="ayhemTurnstile"', "Primary Auth screen must render the challenge container");
  includes(social, "getAyhemCaptchaToken()", "Social Auth must require a token when Turnstile is configured");
  assert(!config.includes("turnstileSecret"), "Turnstile secret must never be stored in browser configuration");
});
