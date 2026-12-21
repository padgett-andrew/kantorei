# Kantorei Architecture & Subsystems

Kantorei is a unified **Public Website + Authenticated Singer Portal** for a 501(c)(3) choral ensemble in the Twin Cities, built with **Astro 5** (`output: 'server'`, `@astrojs/cloudflare`), **React 19** islands, and **Tailwind CSS v4** on **Cloudflare Workers**.

---

## 1. Core Design Principle: Bus-Factor Maintainability
Non-technical board members, librarians, and section leaders operate the entire site through a single **Choir Google Sheet**, **Google Drive Shared Drive**, **Ticket Tailor**, **Little Green Light (LGL)**, and **MailerLite** — with zero SQL database maintenance and zero code deploys for copy, concert, or roster changes.

- **Brand Identity:** Warm light-only Navy (`#0d1826`), Burnished Copper (`#b16437`), and Ivory (`#FAF7F2`) defined in `src/styles/global.css`.
- **Zero Node-Only SDKs in Workers:** All external integrations use Web Crypto (`jose`) and native `fetch()` REST calls for near-zero cold starts.

---

## 2. Layered Module Architecture

1. **`src/types/{portal,public,schedule,seating}.ts` (Leaf Types):**
   Focused domain interfaces, literal unions, and tiny type predicates/parsers (`canAccessPortal`, `parseSnackEntry`, `findSingerSeatInChart`). Zero upward imports into `src/lib/`, `src/components/`, or `src/pages/`.
2. **`src/lib/domain/*` (Pure Domain Logic):**
   Zero `fetch()` calls and zero provider imports: Zod row schemas (`schemas-portal.ts`, `schemas-public.ts`), natural date parsing (`dates-parser.ts`, `dates-concerts.ts`), pure-JS HTML sanitizer (`sanitize.ts`), DOCX XML parser (`docx.ts`), concert program builder (`program*.ts`), Ticket Tailor deduplication/merge (`tickettailor-merge.ts`), iCalendar RFC 5545 generator (`calendar.ts`), Schema.org JSON-LD (`seo.ts`), config variable interpolation (`config-interpolate.ts`), absence recipient formatter (`absence-recipients.ts`), map/YouTube URL utilities (`maps.ts`, `youtube.ts`), and `utils.ts`.
3. **`src/lib/providers/*` (External HTTP / REST Adapters):**
   - `providers/google/`: Service Account RS256 JWT + Sheets/Drive REST client (`client.ts` with `valueInputOption=RAW` and formula-injection sanitization), Google OAuth PKCE (`oauth.ts`), Shared Drive repertoire & docs (`drive-repertoire.ts`, `drive-docs.ts`, `drive-authz.ts`), sheet readers (`sheets-config.ts`, `sheets-operations.ts`, `sheets-public.ts`, `sheets-warnings.ts`), primary-key safe mutations (`mutations-attendance.ts`, `mutations-roster-schedule.ts`, `mutations-seating-bulletin.ts`), Google Calendar sync (`calendar.ts`), workspace link builders (`workspace-links.ts`), and local-dev sandbox fixtures (`demo-*.ts`).
   - `providers/email/`: Resend REST transport (`email-transport.ts`), absence/late alerts (`email-absences.ts`), OTP & welcome emails (`email-auth-welcome.ts`), and audition notifications (`email-auditions.ts`).
   - `providers/tickettailor/`: Ticket Tailor `/v1/events` fetcher (`tickettailor-api.ts`) and checkout/partner URL resolver (`tickettailor-urls.ts`).
   - `providers/mailerlite.ts`, `providers/mailchimp.ts`, `providers/newsletter.ts`: Dual-provider newsletter router supporting Mailchimp Marketing API v3 (active) and MailerLite v2 (post-migration target) with automatic audience/group discovery.
   - `providers/media.ts`: Zero-quota YouTube Atom RSS feed fetcher.
   - `providers/instagram.ts`: Official Instagram API media fetcher (`graph.instagram.com` / `graph.facebook.com`, 30-min edge cache) with `Config.Instagram_Posts` and curated shortcode fallback.
4. **`src/lib/{auth,cache,env,fetch-with-timeout,offline-queue}.ts` (Runtime Primitives):**
   Environment policy & tier resolution (`env.ts`), Cloudflare Cache API (`caches.default`) with local dev Map fallback and tag invalidation (`cache.ts`), stateless JWT sessions/OTP + route guards (`auth.ts`), and browser offline mutation queue (`offline-queue.ts`).
5. **`src/middleware.ts`, `src/pages/**`, `src/components/**`:**
   Edge auth hydration, CSRF protection, security headers, SSR Astro pages, JSON API routes, and React interactive islands. `src/components/**` never imports from `src/lib/providers/**`.

---

## 3. Authentication & Defense-in-Depth

1. **Google OAuth 2.0 PKCE (`/api/auth/google` → `/api/auth/google/callback`):**
   Web Crypto S256 PKCE verifier/state in `httpOnly` cookies, JWKS `id_token` verification via `jose`, live `Roster` check (`canAccessPortal`), 180-day `httpOnly` `SameSite=Lax` HS256 JWT cookie (`kantorei_session`).
2. **Stateless 6-Digit Email OTP (`/api/auth/otp/send` → `/api/auth/otp/verify`):**
   Supports non-Google singer emails with zero database. Sets a 10-minute signed `kantorei_otp` cookie with `SHA-256(email:code:AUTH_SECRET)` (and an indistinguishable decoy cookie for unknown emails to prevent roster enumeration). Verified with constant-time `timingSafeEqual`.
3. **60-Second Live Roster Re-Hydration & Route Guards:**
   `src/middleware.ts` verifies `kantorei_session` and re-checks the cached `Roster` (60s TTL) on every `/portal/*` and protected `/api/*` request. Deleting a singer row or marking them `Inactive` revokes access within 60 seconds (never falling through to JWT claims; fallback to verified JWT claims happens *only* when Google Sheets is unreachable).
   Every protected `/api/*` and `/portal/*` handler additionally enforces `requireSinger()` or `requireAdmin()` directly (verified mechanically by `tests/invariants/architecture.test.ts`).
4. **Strict Dev Preview Gate:**
   `isDevPreviewEnabled()` requires `import.meta.env.DEV === true && DEV_PREVIEW_BYPASS === 'true'`. Mock sandbox sheet mode (`isSandboxSheetMode()`) is likewise locked to `import.meta.env.DEV === true`.

---

## 4. Key Data Flows & Security Controls

- **Primary-Key Safe Sheet Writes:** Mutations (`mutations-*.ts`) never trust client `rowIndex`. Every write performs an uncached primary-key lookup (`Event_ID`, normalized `Email`, `(Event_ID, Singer_Email)`, `Chart_ID`) and sanitizes formula-injection prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) with `valueInputOption=RAW`.
- **Edge Caching & Stale-on-Error (`src/lib/cache.ts`):** Uses Cloudflare `caches.default` keyed by active request origin (`setActiveCacheOrigin`), with instant tag invalidation on mutations (`schedule`, `absences`, `roster`, `seating`, `messages`).
- **Authorized Repertoire Streaming (`/api/music/[fileId]`):** Calls `requireSinger()` and `isAuthorizedRepertoireFile()` (`providers/google/drive-authz.ts`) to prove the requested `fileId` lives inside the configured Repertoire Drive folder before streaming bytes (with HTTP `Range` / `206 Partial Content` for ForScore on iPads) or exporting Google Docs HTML/PDF.
- **Subscribable Calendar (`/api/calendar.ics`):** Generates RFC 5545 `text/calendar` authenticated via stateless HMAC query token (`?token=...`) or active singer session.
- **Fail-Closed Webhooks (`/api/webhooks/{tickettailor,incoming-email}`):** Outside local development, return HTTP `503` if webhook secrets are unset or `"DEMO"`, and verify signatures/secrets in constant time.
- **Box Office & Fundraising:** Flex Season Pass + concert embeds (`TicketTailorEmbed.tsx`) and Little Green Light Enhanced Checkout (`LGLFormEmbed.tsx`) handle 100% of payment math off-site.
