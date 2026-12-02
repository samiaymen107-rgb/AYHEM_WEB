# AYHEM Payment Provider Assessment

Assessment date: 2026-12-02

## Executive decision

Prioritize **Google Play Billing for the first Android subscription channel**, subject to completing the merchant profile and identity/payment verification in Play Console. Keep Huawei IAP as a parallel AppGallery option, but do not assume the current individual developer account can receive payouts until AppGallery Connect confirms Merchant Service eligibility for this account.

Do not implement a website card checkout until a payment service explicitly confirms that it onboards a Tunisia-based individual and supports recurring subscriptions, payouts, refunds, and required tax documentation.

## Evidence from official platform documentation

### Google Play

- Google lists Tunisia as supporting both Play developer registration and merchant registration, with USD as the developer default currency. This is a strong indication that a Tunisia-based developer can apply for merchant capability; it is not proof that this specific account has completed verification or has payout approval.
- Apps distributed through Google Play that charge for digital app features or subscriptions generally must use Google Play Billing, unless a documented policy exception applies.

Sources:
- https://support.google.com/googleplay/android-developer/answer/9306917
- https://support.google.com/googleplay/android-developer/answer/9858738

### Huawei AppGallery

- Huawei's IAP country coverage page lists Tunisia with bank-card payment in TND.
- Huawei's developer-services eligibility matrix says individual developers have Merchant Service only in some countries and marks Payment Service unavailable for individual developers, while enterprise developers have Payment Service. This distinction means country coverage alone does not establish that this particular individual developer account can activate IAP and receive settlement.
- Huawei's IAP setup guidance requires Merchant Service and payout bank/tax information.

Sources:
- https://developer.huawei.com/consumer/en/doc/HMS-Guides/iap-service-introduction-v4/
- https://developer.huawei.com/consumer/en/doc/help/developerrights-0000001053174003/
- https://developer.huawei.com/consumer/en/doc/HMSCore-Guides/config-agc-0000001050033072/

## Channel decision

| Channel | Current assessment | Next verification |
|---|---|---|
| Google Play Android | Preferred first route | Confirm Play Console merchant profile, payment profile, identity and payout setup |
| Huawei AppGallery | Technically supports Tunisia card payments; account-type eligibility uncertain | Check Merchant Service / IAP activation for this exact individual account |
| AYHEM website checkout | Not selected | Compare providers that onboard Tunisian individuals and support recurring billing |

## Rules before implementation

1. Never route Google Play-distributed digital subscriptions to an external checkout unless AYHEM has verified a specific applicable policy exception/program.
2. Do not use another person's merchant account, bank account, identity, or country to bypass eligibility.
3. Do not store card numbers, CVVs, banking passwords, or one-time codes in AYHEM.
4. Do not advertise Plus as purchasable until merchant approval, store product configuration, purchase verification, entitlements, renewal/cancellation handling, and support are all tested.
5. Treat platform documentation as policy guidance, not confirmation of this developer's account state.

## Go / no-go

- Google Play Billing: **GO for sandbox/integration design; NO-GO for live sales until account verification and end-to-end tests pass.**
- Huawei IAP: **HOLD pending account-specific eligibility confirmation.**
- Website checkout: **HOLD pending provider and legal/tax review.**
