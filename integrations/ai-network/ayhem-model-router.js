/** Deterministic, bounded two-tier router. No network calls or user-data storage. */
export function classifyAyhemRequest(message) {
  const text = typeof message === "string" ? message.trim() : "";
  const p = text.toLocaleLowerCase();
  let score = 0;
  if (text.length >= 700) score += 2;
  if (text.length >= 1600) score += 2;
  const questionMarks = (text.match(/[؟?]/gu) || []).length;
  if (questionMarks >= 2) score += 1;
  const complexityGroups = [
    /تحليل|حلل|استنتج|برهن|evaluate|reason|debug|استكشاف أخطاء/iu,
    /قارن|مقارنة|بدائل|مفاضلة|trade.?off|compare|versus/iu,
    /خطة استراتيجية|خطة عمل|معمارية|architecture|تصميم نظام|system design/iu,
    /قانون|عقد|استثمار|ميزانية|مخاطر|امتثال|security|أمن معلومات/iu,
    /خطوة بخطوة|متعدد المراحل|عدة شروط|عدة ملفات|multiple files|multi.?step/iu,
  ];
  for (const pattern of complexityGroups) if (pattern.test(p)) score += 1;
  if (/\b(function|class|interface|async|await|SELECT|CREATE TABLE|stack trace)\b/u.test(text)) score += 2;
  if (text.split(/\n+/u).filter(line => line.trim()).length >= 12) score += 1;
  return Object.freeze({ tier: score >= 2 ? "strong" : "fast", score });
}

/** @param {(name: string) => string | undefined} readEnv */
export function selectAyhemModel(message, readEnv = (_name) => undefined) {
  const route = classifyAyhemRequest(message);
  const configured = route.tier === "strong"
    ? readEnv("GROQ_MODEL_STRONG")
    : readEnv("GROQ_MODEL_FAST") || readEnv("GROQ_MODEL");
  const model = typeof configured === "string" && configured.trim()
    ? configured.trim()
    : route.tier === "strong" ? "openai/gpt-oss-120b" : "openai/gpt-oss-20b";
  return Object.freeze({ ...route, model });
}
