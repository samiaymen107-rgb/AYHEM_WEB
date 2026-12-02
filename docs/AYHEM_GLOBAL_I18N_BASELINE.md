# AYHEM global internationalization — implementation baseline

## Current verified public-site coverage

The public website currently has three complete static routes:
- Arabic: `site/index.html` (`ar`, RTL)
- English: `site/en/index.html` (`en`, LTR)
- French: `site/fr/index.html` (`fr`, LTR)

These are the only locales marked `available`. No claim of worldwide UI translation is made.

## Locale registry added in this branch

`site/i18n/locale-registry.js` is a dependency-free metadata layer. It:
- lists locale identifiers, native labels and text direction;
- distinguishes `available` from `planned`;
- normalizes regional tags such as `ar-TN` and `fr-CA`;
- resolves an explicit supported preference before browser language preferences;
- falls back to English when no supported locale is detected;
- exposes direction metadata for future RTL/LTR rendering.

The registry does not yet alter the live site or app, and planned locales are not selectable or advertised as translated. This is deliberate: metadata is not a translation.

## Candidate expansion set

The registry includes candidates across Europe, Africa, Asia and RTL scripts, including Spanish, Portuguese, German, Italian, Turkish, Russian, Simplified Chinese, Japanese, Korean, Hindi, Urdu, Persian, Hebrew, Indonesian, Swahili, Hausa, Amharic, Yoruba, Igbo, Bengali, Tamil, Thai and Vietnamese.

Candidate inclusion does not imply translation quality, model proficiency, or release support.

## Required release gates for each locale

1. Translate every user-visible string in the target surface (navigation, forms, errors, notices, privacy/help).
2. Native-language review for meaning, tone and accessibility.
3. Verify font shaping, line wrapping, dates/numbers and keyboard/input behavior.
4. Verify RTL layout where applicable, including mixed-script text and punctuation.
5. Add automated tests for locale selection, complete key coverage and direction.
6. Mark the locale `available` only after all checks pass.

## Next integration stages

1. Integrate the registry into the public site language selector and locale persistence.
2. Extract app UI strings from the existing `index.html` and scripts into translation catalogs.
3. Add a per-device/per-user language preference without changing conversation history, stored memory, authentication or Supabase data.
4. Make assistant response language follow the user's current message/preference at the AI request boundary, after inspecting the prompt assembly path.
5. Test web and Android separately before enabling any new locale.

## Safety boundaries

This branch is isolated. No production deployment, merge, Supabase schema/data/auth changes, payment work, or conversation/memory rewrites are included. Existing Arabic, English and French pages remain unchanged.
