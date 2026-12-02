# AYHEM GitHub Pages deployment

## Public routes

- Official public landing page: `/`
- Existing AYHEM application: `/app/`

The deployment workflow packages the current repository into the Pages artifact under `app/`, then publishes `site/index.html` as the root `index.html`. The source `index.html` in the repository is not moved, renamed, or overwritten.

## One-time repository setting

After merging this change, open **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**. This is required for the `actions/deploy-pages` deployment workflow. Do not choose a branch/folder source.

The workflow runs on pushes to `main` and can also be started manually from Actions. A successful website-check workflow alone does not publish a site.

## Safety and release notes

- The deployment is static and does not configure payments, analytics, external tracking, Supabase, or authentication.
- No APK is exposed by this deployment.
- The original application files remain unchanged in the repository and are copied into the `app/` path only in the generated Pages artifact.
- After deployment, verify both `/` and `/app/` on desktop and mobile.
