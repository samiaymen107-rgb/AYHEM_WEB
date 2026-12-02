/**
 * AYHEM Free / Plus product catalog.
 *
 * Display-only prototype model. This is NOT an authorization or billing system.
 * Never trust a client-side plan value to unlock server resources.
 * Paid features remain unavailable until server-side entitlements, payment,
 * consent, privacy, and support flows are implemented and reviewed.
 */
export const PLAN_CATALOG = Object.freeze({
  free: Object.freeze({
    id: "free",
    name: "AYHEM Free",
    priceLabel: "مجاني",
    state: "available",
    description: "الأساسيات دون اشتراك",
  }),
  plus: Object.freeze({
    id: "plus",
    name: "AYHEM Plus",
    priceLabel: "السعر سيُعلن لاحقًا",
    state: "planned",
    description: "ميزات متقدمة قيد الإعداد",
  }),
});

export const FEATURE_CATALOG = Object.freeze([
  Object.freeze({ id: "core_chat", label: "المحادثة الأساسية", free: "available", plus: "available" }),
  Object.freeze({ id: "basic_organization", label: "التنظيم والمهام الأساسية", free: "available", plus: "available" }),
  Object.freeze({ id: "existing_privacy_controls", label: "ضوابط الخصوصية والموافقة", free: "available", plus: "available" }),
  Object.freeze({ id: "expanded_usage", label: "حدود استخدام موسعة", free: "not_included", plus: "planned" }),
  Object.freeze({ id: "advanced_document_tools", label: "أدوات متقدمة للوثائق", free: "not_included", plus: "planned" }),
  Object.freeze({ id: "advanced_reports", label: "تقارير وتحليلات متقدمة", free: "not_included", plus: "planned" }),
]);

export function getFeatureStatus(planId, featureId) {
  const feature = FEATURE_CATALOG.find((item) => item.id === featureId);
  if (!feature || !PLAN_CATALOG[planId]) return "unknown";
  return feature[planId];
}
