# AYHEM Vercel deployment

## Purpose

This configuration lets Vercel publish the same public website structure as the existing GitHub Pages workflow, without replacing or moving the application source.

## Routes

- `/` — official Arabic landing page from `site/index.html`
- `/en/` — English landing page
- `/fr/` — French landing page
- `/app/` — original AYHEM application, copied from the repository root

## Build

Vercel runs `npm run build:vercel`. The script assembles the static site into `_site/`, which is the configured output directory.

The packaging excludes repository metadata, build output, dependency folders, and common local secret/key files. It does not add environment variables or embed credentials.

## Separation and safety

- The GitHub Pages workflow is unchanged.
- Android preparation/build scripts are unchanged.
- No Supabase, Cloudflare, API, or authentication settings are configured here.
- No production deployment is initiated by this configuration change alone.
- Review the generated preview and route behavior before promoting a deployment to production.
