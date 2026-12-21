# Environment Policy, Operations & SEO Architecture

## 1. Environment Tiers (`src/lib/env.ts`)

| Tier | Runtime & Detection | Permitted Fallbacks & Invariants |
| :--- | :--- | :--- |
| **`development`** | `astro dev` (`import.meta.env.DEV === true`) | Zero-setup mock sandbox if `GOOGLE_SHEET_ID="DEMO"`, dev fallback `AUTH_SECRET` allowed, OTP printed locally if Resend unset, `DEV_PREVIEW_BYPASS="true"` enables 1-click role switcher. |
| **`preview`** | `wrangler dev` (`npm run preview`) / PR previews | Cloudflare Workers runtime reading `.dev.vars` (`npm run env:sync-dev`); `DEV_PREVIEW_BYPASS` and mock sandbox disabled; Resend sandboxing (`SANDBOX_OVERRIDE_EMAIL` or `onboarding@resend.dev`) protects real singers. |
| **`production`** | Cloudflare Workers (`kantorei-web`) | Strict invariants: `AUTH_SECRET >= 32` chars (never default), `DEV_PREVIEW_BYPASS` prohibited, live Google Service Account + non-`DEMO` `GOOGLE_SHEET_ID`, `PUBLIC_SITE_URL` must use `https://`, fail-closed webhook secrets. |

### Key Environment Variables (`.env` / `.dev.vars` / Cloudflare Secrets)
- **Site & Auth:** `ENVIRONMENT`, `PUBLIC_SITE_URL`, `AUTH_SECRET` (`openssl rand -base64 32`), `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `DEV_PREVIEW_BYPASS` (local dev only).
- **Google Workspace:** `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_PRIVATE_KEY` (escaped `\n` normalized at runtime), `GOOGLE_SHEET_ID`, `REPERTOIRE_DRIVE_FOLDER_ID`, `GOOGLE_CALENDAR_ID`.
- **Email & Newsletter (Worker Secrets Only):** `RESEND_API_KEY`, `PORTAL_FROM_EMAIL`, `SANDBOX_OVERRIDE_EMAIL`, `MAILERLITE_API_KEY`, `MAILERLITE_GROUP_ID`, `MAILCHIMP_API_KEY`, `MAILCHIMP_AUDIENCE_ID`.
- **Box Office & Webhooks:** `PUBLIC_TICKET_TAILOR_BOX_OFFICE_URL`, `TICKET_TAILOR_API_KEY`, `TICKET_TAILOR_WEBHOOK_SECRET`, `EMAIL_BOT_WEBHOOK_SECRET`, `PUBLIC_LGL_FORM_URL`, `YOUTUBE_CHANNEL_ID`.
- **Official Instagram API (Worker Secrets Only):** `INSTAGRAM_ACCESS_TOKEN` (Instagram Login `IG...` token or Meta Business System User `EAA...` token), `INSTAGRAM_USER_ID` (required for `graph.facebook.com` System User tokens).

---

## 2. Verification, Operational CLI & CI/CD

### Verification Entrypoints
- `npm run verify:fast`: `lint` + `typecheck` + `check:sizes` + `test` (inner development loop).
- `npm run verify`: Full CI parity (`verify:fast` + `cf:dry-run`).
- `npm run deploy`: Gated strictly on `npm run verify` before `npx --no-install wrangler deploy`.

### Operational Scripts (`scripts/`)
- `npm run dev:doppler`: Optional local dev via Doppler (`doppler.yaml` → `kantorei`/`dev`) without a plaintext `.env` or `.dev.vars` on disk (remove `.dev.vars` if present so Wrangler reads `process.env`).
- `npm run doctor:env` / `npm run doctor:env:prod`: Audit local or production environment policy invariants.
- `npm run env:sync-dev`: Sync `.env` into `.dev.vars` for `wrangler dev`.
- `npm run init:sheets`: Idempotently provision Choir Google Sheet tabs, headers, and dropdown validations.
- `npm run backup:sheets`: Snapshot all sheet tabs to git-ignored `backups/` JSON.
- `npm run deploy:secrets`: Verify production `AUTH_SECRET` entropy before `wrangler secret bulk`.
- `npm run verify:google` / `verify:resend` / `verify:mailerlite` / `verify:instagram`: Live credential smoke checks (`verify:instagram -- --refresh` renews 60-day Instagram Login tokens).

### CI/CD & Health Monitoring
- **`.github/workflows/ci-cd.yml`:** Calls shared `padgett-andrew/workflows` on Node 24 (`.node-version`) with lockfile-pinned `wrangler`. PRs run full verification + Worker preview deploy; merges to `main` deploy to `production`, verify `/api/health` (`status: healthy|ok`), and roll back automatically on smoke failure.
- **`/api/health` (`src/pages/api/health.ts`):** Verifies live Google Sheets/Drive/Resend/Ticket Tailor/MailerLite/Instagram connectivity without leaking credentials; returns HTTP `503` if production is misconfigured or critical providers fail.
- **`.github/workflows/health-check.yml`:** Weekly scheduled probe auditing live `/api/health`.

---

## 3. SEO & Entity Disambiguation (`kantoreimn.org` vs `kantorei.org`)

### Entity Disambiguation
- **Kantorei (Minnesota)** operates at **`kantoreimn.org`** (with `kantorei.net` 301-redirected; founded 1988 by Dr. Axel Theimer in Minneapolis & Saint Paul, MN; led by Artistic Director Adam Reinwald).
- **Kantorei (Colorado)** is an unrelated choir at `kantorei.org` (founded 1997 in Denver, CO).
- `src/lib/domain/seo.ts` injects Schema.org `["MusicGroup", "PerformingGroup", "NGO"]` JSON-LD across all public pages with explicit `foundingDate: "1988"`, `founder`, `musicDirector`, Minnesota `areaServed`, `disambiguatingDescription`, Minnesota-anchored `sameAs` links (`@kantoreiMN`, `kantorei_mn`, `kantoreimn`), and Geo metadata (`US-MN`, `45.0506;-93.1818`).

### Structured Data & Crawl Hygiene
- **`MusicEvent` JSON-LD (`/concerts`, `/`):** Dynamically generated for scheduled concerts with venue, address, dates, performer, and ticketing URLs.
- **`FAQPage` JSON-LD (`/auditions`):** Targets Twin Cities choral audition queries (SATB parts, rehearsal cadence, vocal health philosophy, dues-free access).
- **`public/robots.txt`:** Allows public pages and sitemap while disallowing `/portal/`, `/api/`, and `/login`.
- **`src/pages/sitemap.xml.ts`:** Edge-cached XML sitemap with dynamic concert anchors.
- **`src/layouts/PublicLayout.astro`:** Emits canonical `<link rel="canonical">`, absolute OpenGraph/Twitter cards, and page-specific JSON-LD.
