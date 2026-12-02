/**
 * Server-side AYHEM plan resolver.
 *
 * SECURITY: Call only with a purchase row loaded by trusted server code after
 * provider verification. Never pass a client-supplied plan or purchase object.
 * This module does not verify store receipts; it only evaluates trusted state.
 */
const TRUSTED_PROVIDERS = new Set(["google_play", "huawei_iap"]);
const ACTIVE_STATES = new Set(["active", "grace_period"]);

export function resolveAyhemPlan({
  authenticatedUserId,
  verifiedPurchase,
  allowedProductIds = [],
  now = Date.now(),
} = {}) {
  const deny = Object.freeze({ plan: "free", reason: "no_valid_verified_purchase" });

  if (typeof authenticatedUserId !== "string" || !authenticatedUserId.trim()) return deny;
  if (!verifiedPurchase || typeof verifiedPurchase !== "object" || Array.isArray(verifiedPurchase)) return deny;
  if (verifiedPurchase.user_id !== authenticatedUserId) return deny;
  if (verifiedPurchase.verification_status !== "verified") return deny;
  if (!TRUSTED_PROVIDERS.has(verifiedPurchase.provider)) return deny;
  if (!Array.isArray(allowedProductIds) || allowedProductIds.length === 0) return deny;
  if (!allowedProductIds.includes(verifiedPurchase.product_id)) return deny;
  if (!ACTIVE_STATES.has(verifiedPurchase.subscription_status)) return deny;
  if (verifiedPurchase.purchase_state !== "purchased") return deny;
  if (verifiedPurchase.acknowledged !== true) return deny;
  if (verifiedPurchase.refunded_at || verifiedPurchase.revoked_at) return deny;

  const expiresAt = Date.parse(verifiedPurchase.expires_at);
  if (!Number.isFinite(expiresAt) || expiresAt <= Number(now)) return deny;

  return Object.freeze({ plan: "plus", reason: "verified_active_subscription" });
}
