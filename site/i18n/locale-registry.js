/**
 * AYHEM locale registry — metadata only.
 * A locale is selectable as "available" only after its UI copy is translated,
 * reviewed and tested. Planned locales are intentionally not advertised yet.
 */
export const LOCALES = Object.freeze({
  ar: { label: "العربية", nativeName: "العربية", dir: "rtl", status: "available" },
  en: { label: "English", nativeName: "English", dir: "ltr", status: "available" },
  fr: { label: "Français", nativeName: "Français", dir: "ltr", status: "available" },
  es: { label: "Español", nativeName: "Español", dir: "ltr", status: "planned" },
  pt: { label: "Português", nativeName: "Português", dir: "ltr", status: "planned" },
  de: { label: "Deutsch", nativeName: "Deutsch", dir: "ltr", status: "planned" },
  it: { label: "Italiano", nativeName: "Italiano", dir: "ltr", status: "planned" },
  tr: { label: "Türkçe", nativeName: "Türkçe", dir: "ltr", status: "planned" },
  ru: { label: "Русский", nativeName: "Русский", dir: "ltr", status: "planned" },
  zh: { label: "简体中文", nativeName: "简体中文", dir: "ltr", status: "planned" },
  ja: { label: "日本語", nativeName: "日本語", dir: "ltr", status: "planned" },
  ko: { label: "한국어", nativeName: "한국어", dir: "ltr", status: "planned" },
  hi: { label: "हिन्दी", nativeName: "हिन्दी", dir: "ltr", status: "planned" },
  ur: { label: "اردو", nativeName: "اردو", dir: "rtl", status: "planned" },
  fa: { label: "فارسی", nativeName: "فارسی", dir: "rtl", status: "planned" },
  he: { label: "עברית", nativeName: "עברית", dir: "rtl", status: "planned" },
  id: { label: "Bahasa Indonesia", nativeName: "Bahasa Indonesia", dir: "ltr", status: "planned" },
  sw: { label: "Kiswahili", nativeName: "Kiswahili", dir: "ltr", status: "planned" },
  ha: { label: "Hausa", nativeName: "Hausa", dir: "ltr", status: "planned" },
  am: { label: "አማርኛ", nativeName: "አማርኛ", dir: "ltr", status: "planned" },
  yo: { label: "Yorùbá", nativeName: "Yorùbá", dir: "ltr", status: "planned" },
  ig: { label: "Asụsụ Igbo", nativeName: "Asụsụ Igbo", dir: "ltr", status: "planned" },
  bn: { label: "বাংলা", nativeName: "বাংলা", dir: "ltr", status: "planned" },
  ta: { label: "தமிழ்", nativeName: "தமிழ்", dir: "ltr", status: "planned" },
  th: { label: "ไทย", nativeName: "ไทย", dir: "ltr", status: "planned" },
  vi: { label: "Tiếng Việt", nativeName: "Tiếng Việt", dir: "ltr", status: "planned" },
  nl: { label: "Nederlands", nativeName: "Nederlands", dir: "ltr", status: "planned" },
  pl: { label: "Polski", nativeName: "Polski", dir: "ltr", status: "planned" },
  uk: { label: "Українська", nativeName: "Українська", dir: "ltr", status: "planned" },
  el: { label: "Ελληνικά", nativeName: "Ελληνικά", dir: "ltr", status: "planned" },
  ha: { label: "Hausa", nativeName: "Hausa", dir: "ltr", status: "planned" }
});

export const AVAILABLE_LOCALES = Object.freeze(
  Object.keys(LOCALES).filter((code) => LOCALES[code].status === "available")
);

export function normalizeLocale(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const normalized = value.trim().replaceAll("_", "-").toLowerCase();
  const base = normalized.split("-")[0];
  return Object.hasOwn(LOCALES, normalized) ? normalized : (Object.hasOwn(LOCALES, base) ? base : null);
}

/** Resolve explicit preference first, then browser language order, then English. */
export function resolveLocale({ preferred = null, languages = [] } = {}) {
  const preferredCode = normalizeLocale(preferred);
  if (preferredCode && LOCALES[preferredCode].status === "available") return preferredCode;
  for (const language of languages) {
    const code = normalizeLocale(language);
    if (code && LOCALES[code].status === "available") return code;
  }
  return "en";
}

export function getTextDirection(locale) {
  const code = normalizeLocale(locale);
  return code ? LOCALES[code].dir : "ltr";
}
