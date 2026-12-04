# AYHEM Official Website

## Purpose
A multilingual public landing page, separate from the existing application entry point:
- Arabic RTL: `site/index.html` → public root `/`
- English LTR: `site/en/index.html` → public route `/en/`
- French LTR: `site/fr/index.html` → public route `/fr/`

## Current behavior
- Presents AYHEM in Arabic, English and French with consistent product positioning.
- Links each language version to the existing app and its privacy, terms and support pages.
- Describes the initial free-use phase; Plus remains planned.
- Explicitly states that purchases and subscriptions are not enabled.
- Does not offer an APK download until a signed and tested release exists.
- Uses inline CSS and a small inline year label; no external runtime scripts, payment SDKs, analytics or tracking pixels.

## Deployment
The GitHub Pages workflow publishes the three landing pages at `/`, `/en/` and `/fr/`, while preserving the existing app at `/app/`. The source app entry point is not replaced.

## Validation
Run:
```sh
node --test tests/ayhem-official-site.test.mjs
```

## Release gates
Before public promotion:
1. Verify all language routes and relative links on desktop and mobile.
2. Review translated legal pages separately before representing them as localized legal terms.
3. Publish a signed, tested Android release before adding a download link.
4. Keep payments and subscriptions disabled until separately approved and ready.
