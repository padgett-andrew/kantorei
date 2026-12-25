# Kantorei — Public Website & Singer Portal

A unified, zero-maintenance **Public Marketing Website + Authenticated Singer Portal** built for [Kantorei](https://kantoreimn.org) (501(c)(3) choral ensemble in Minnesota).

Hosted on **Cloudflare Workers** (`Astro 7 + React 19 + Tailwind CSS v4`), powered entirely by a **Choir Google Sheet** and **Google Drive Shared Folder** with zero SQL/NoSQL databases to manage or pay for.

---

## Documentation Directory

| Document | Audience | Description |
| :--- | :--- | :--- |
| **[`docs/admin-guide.md`](./docs/admin-guide.md)** | **Choir Board & Admins** | Non-technical operations manual for the Artistic Director, Music Librarian, Section Leaders, and Managing Director (managing the roster, uploading music, roll call attendance, snack claims, and ticketing). |
| **[`docs/contingency-plan.md`](./docs/contingency-plan.md)** | **Board & Successors** | 3-tier bus-factor continuity plan, Squarespace + Singer Portal migration blueprints, account ownership audit, and repo decoupling checklist. |
| **[`docs/production-handover.md`](./docs/production-handover.md)** | **Dev / Maintainers** | Step-by-step runbook for moving from staging (`*.workers.dev`) to Kantorei's official 501(c)(3) Cloudflare account at `kantoreimn.org`. |
| **[`ARCHITECTURE.md`](./ARCHITECTURE.md)** | **Engineers & Agents** | Top-level module map, layer dependency rules, and ADR index. |
| **[`docs/architecture.md`](./docs/architecture.md)** | **Engineers** | Subsystems, Web Crypto auth flows, Drive IDOR protection, caching, and primary-key safe sheet writes. |
| **[`docs/sheets-schema.md`](./docs/sheets-schema.md)** | **Engineers & Admins** | Canonical Choir Google Sheet tab & column specifications and dynamic `{Token}` interpolation. |
| **[`docs/seo-and-ops.md`](./docs/seo-and-ops.md)** | **Engineers** | Environment tiers, operational CLI scripts, CI/CD, and `kantoreimn.org` SEO entity disambiguation. |

---

## Core Architecture & Philosophy

1. **Zero Database Maintenance:** The Choir Google Sheet and a Google Shared Drive serve as the entire CMS and database via lightweight REST APIs + `jose` RS256 Web Crypto JWTs.
2. **Zero Hosting Seat Tax & Zero Egress Fees:** Hosted on Cloudflare Workers ($0 free tier, unlimited board access, 0ms cold starts, and $0 egress fees for streaming rehearsal MP3s and score PDFs).
3. **Universal Singer Login:** Supports both 1-click **"Continue with Google"** OAuth and a **stateless 6-digit Email Login Code (OTP)** via Resend, allowing singers on `@icloud.com`, `@outlook.com`, `@yahoo.com`, or university emails to log in with zero database overhead.
4. **Resilient Edge Caching:** Cloudflare Cache API (`caches.default`) with serve-stale-on-error fallbacks and exponential backoff retries, ensuring the portal stays up even during Google API hiccups.
5. **Sandbox Resilience:** The codebase functions out-of-the-box in local development with realistic mock data even before live Google or Resend credentials are configured.

---

## Quick Start (Local Development)

The repository comes pre-configured with **Interactive Sandbox Mode** (`GOOGLE_SHEET_ID="DEMO"` and `DEV_PREVIEW_BYPASS="true"` in `.env.example`). Clone the repository and run:

```bash
# 1. Install dependencies
npm install

# 2. Copy the development environment template
cp .env.example .env

# 3. Start local development server
npm run dev
```

Open **`http://localhost:4321`**:
* **Public Site & Box Office:** `/`, `/concerts`, `/about`, `/support`, `/media`
* **Singer Authentication:** `/login` (1-click Google OAuth or 6-digit Email OTP)
* **Authenticated Singer Portal:**
  * `/portal`: Dashboard with next rehearsal call, announcements, and 1-tap iCal calendar subscription.
  * `/portal/music`: Tablet & ForScore-optimized repertoire browser with audio part player.
  * `/portal/seating`: Formation risers, seat locator, and 1-tap mobile attendance roll call.
  * `/portal/absences`: Self-service absence reporting and section leader notifications.
  * `/portal/snacks`: 1-tap hospitality snack signup board.
  * `/portal/directory`: Member contact directory and administrative roster manager.
  * `/portal/handbook`: Sanitized Google Doc Choir Handbook reader.

---

## CLI Tooling & Command Reference

```bash
# Development & Verification
npm run dev              # Starts Astro 7 dev server with HMR at http://localhost:4321
npm run verify:fast      # Runs lint, typecheck, check:sizes, and unit/invariant tests
npm run verify           # Full CI parity: verify:fast + production build & wrangler dry-run
npm run preview          # Runs local Cloudflare Workers preview via wrangler dev

# Environment & Diagnostic Doctors
npm run doctor:env       # Audits active environment configuration against dev rules
npm run doctor:env:prod  # Audits environment against strict production invariants
npm run env:sync-dev     # Synchronizes .env -> .dev.vars for local wrangler dev

# Database & Schema Management
npm run init:sheets      # Idempotently audits & provisions Choir Sheet tabs with canonical headers
npm run sync:roster      # Idempotently appends canonical roster singer rows into Choir Google Sheet
npm run sync:board       # Idempotently appends board & leadership rows into Choir Google Sheet
npm run backup:sheets          # Creates a timestamped JSON snapshot of the entire Choir Sheet in backups/
npm run export:migration-kit   # Generates a Squarespace copy pack, CSVs, and image assets in backups/
npm run setup:key              # Imports a downloaded Google Cloud Service Account JSON key into .env

# Deployment & Secrets
npm run deploy:secrets   # Safely uploads production secrets to Cloudflare Workers (guards against dev defaults)
npm run deploy           # Runs full npm run verify + Cloudflare Workers deployment
```

---

## Directory Structure

```text
├── .github/workflows/
│   ├── ci-cd.yml               # CI/CD: Verification on PRs + Cloudflare Workers deploy on main
│   └── health-check.yml        # Weekly live /api/health probe
├── docs/
│   ├── architecture.md         # Subsystems, auth flows, Drive IDOR protection & caching
│   ├── sheets-schema.md        # Canonical Choir Google Sheet tab & column reference
│   ├── seo-and-ops.md          # Environment policy, CLI tools, CI/CD & SEO architecture
│   ├── adr/                    # Architecture Decision Records
│   ├── admin-guide.md          # Non-technical Choir Board & Operations Manual
│   └── production-handover.md  # Production go-live runbook for kantoreimn.org
├── scripts/                    # Env doctor, sheet provisioner, backup & secret sync CLIs
├── src/
│   ├── middleware.ts           # Route guard, singer hydration, CSRF defense & security headers
│   ├── types/                  # Leaf domain type slices (portal, public, schedule, seating)
│   ├── lib/
│   │   ├── domain/             # Pure domain logic (Zod schemas, dates, program, sanitize, SEO, .ics)
│   │   ├── providers/          # External REST adapters (google, email, tickettailor, mailerlite, media)
│   │   ├── auth.ts             # JWT sessions, stateless OTP, and requireSinger()/requireAdmin() guards
│   │   ├── cache.ts            # Edge cache with serve-stale-on-error resilience
│   │   └── env.ts              # Typed environment variables, Zod schemas & policy engine
│   ├── components/             # Astro & React islands (zero provider imports)
│   └── pages/                  # Public marketing pages, authenticated portal & API routes
├── tests/                      # Unit tests + tests/invariants/{architecture,security}.test.ts
├── wrangler.jsonc              # Cloudflare Workers serverless deployment configuration
├── AGENTS.md                   # Concise repository engineering constitution
└── ARCHITECTURE.md             # Module map & enforced layer rules
```

---

## Security & Privacy Model

* **Stateless Authentication:** User sessions use Web Crypto HS256 JWTs signed with `AUTH_SECRET` stored in `httpOnly`, `Secure`, `SameSite=Lax` cookies with 180-day choral season persistence. No database sessions or login tables to purge.
* **Live Roster Revocation:** On every protected request, `src/middleware.ts` verifies the singer is currently active in the cached `Roster` sheet. Setting `Active: FALSE` in Google Sheets revokes access globally within 60 seconds.
* **Edge CSRF Defense:** State-mutating API routes (`POST`, `PUT`, `DELETE`) enforce `Sec-Fetch-Site: same-origin` and verify the `Origin` header at the Cloudflare edge.
* **Privacy:** All member phone numbers, email addresses, and database snapshots are git-ignored and never committed to source control.
