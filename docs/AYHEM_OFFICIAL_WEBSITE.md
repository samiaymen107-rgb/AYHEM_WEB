# AYHEM Official Website

## Purpose
A separate Arabic RTL public landing page for AYHEM, located at `site/index.html`. It is intentionally separate from the existing authenticated application entry point at the repository root (`index.html`).

## Current behavior
- Introduces AYHEM and describes current product areas without claiming unverified capabilities.
- Links to the existing app and the current privacy, terms, and support pages.
- Describes Free as the current free direction and Plus as planned.
- Explicitly states that checkout, subscriptions, and paid features are not activated.
- Does not offer an APK download until a signed and tested release exists.
- Uses inline CSS and a tiny inline year label; no external runtime scripts, payment SDKs, analytics, or tracking pixels.

## Preview path
When the repository is hosted with its root preserved, the page path is `/site/`. The existing root application remains at `/`. This change does not configure GitHub Pages, custom domains, DNS, hosting, or production deployment.

## Validation
Run:
```sh
node --test tests/ayhem-official-site.test.mjs
```

## Release gates
Before public promotion:
1. Select and configure a hosting target without replacing the existing app entry point.
2. Test all relative links and the page on real mobile browsers.
3. Confirm legal/contact details and commercial terms.
4. Publish a signed, tested Android release before adding a download link.
5. Enable payment only after provider eligibility, identity verification, terms, refund process, and explicit user consent are ready.
