# AYHEM Android Release Readiness

Assessment date: 2026-12-02

## Verified repository configuration

- Capacitor application ID: `com.ayhem.ai`.
- App name: `AYHEM`.
- Web asset directory: `www`.
- `android/` currently contains the public signing certificate only; the generated Gradle application project is not committed at the inspected main revision.
- The repository has a workflow `.github/workflows/android-signed-release.yml` triggered manually by `workflow_dispatch`.
- The workflow prepares web assets, generates the Capacitor Android project when the Gradle project is absent, synchronizes Capacitor, applies AYHEM branding, restores a keystore from GitHub Actions secrets, configures release signing, builds APK and AAB, verifies the signed APK, and uploads both artifacts.
- The workflow references these repository secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`.
- The workflow uses Java 21, Node 22, Android SDK setup, and `npm install`.
- The root package manifest does not declare a package-lock in the inspected repository listing. Reproducible dependency installation should be addressed before release automation is relied on.

## What is not yet verified

- Whether all four signing secrets exist and match the intended upload keystore.
- Whether the workflow has completed successfully for the current app source.
- Whether the resulting AAB is accepted by Play Console.
- Whether the application ID and signing certificate match the intended Play Console app record.
- Whether the app passes install/upgrade, login, cloud-memory isolation, chat, accessibility, and billing sandbox tests on physical devices.
- Whether the store listing, Data safety, content rating, privacy disclosures, and merchant profile are complete.

No release workflow was dispatched by this assessment. No signing secret was read or changed.

## Release sequence

1. Confirm the Play Console app record uses `com.ayhem.ai` and that the upload certificate matches the public certificate in `android/AYHEM-public-signing-certificate.pem`.
2. Confirm the four GitHub Actions secrets are present and correct without exposing their values in logs or chat.
3. Add a lockfile and use a reproducible dependency install in a reviewed change.
4. Run the signed-release workflow manually and inspect the build result and uploaded AAB.
5. Upload the AAB to an internal testing track; verify installation, upgrade, signing, and app behaviour.
6. Only after the Android and billing sandbox tests pass, prepare a production rollout.

## Safety

- Never commit a private keystore or password.
- Never print secrets in CI logs.
- A successful CI artifact build is not the same as Play approval or public publication.
- Do not replace the existing signing key; losing or changing it can block updates to the existing app listing.
