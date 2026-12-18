# ADR 0001: Google Sheets CMS, Shared Drive Storage, and Stateless Edge Auth

- **Status:** Accepted
- **Date:** 2026-12-18

## Context
Kantorei is a 501(c)(3) volunteer-governed chamber choir in the Twin Cities. Board members, section leaders, and music librarians rotate across seasons and are non-technical. A traditional SQL database, headless CMS admin panel, or custom payment backend creates ongoing hosting cost, migration friction, and bus-factor risk whenever the volunteer web maintainer changes or the ensemble goes on summer hiatus.

## Decision
1. **Single Choir Google Sheet + Google Shared Drive as CMS & Operational Store:**
   All dynamic site copy (`Config`, `Board`, `Leadership`, `Giving_Tiers`, `Concerts`, `Media`) and portal state (`Roster`, `Schedule`, `Absences`, `Seating_Charts`, `Messages`) live in a single Google Sheet, while scores/recordings/handbook live in Google Drive. Access uses a Google Cloud Service Account with RS256 JWTs via `jose` and direct REST `fetch()` calls (zero Node-only SDKs), cached in Cloudflare's edge `caches.default` with tag invalidation and primary-key lookups before every write.
2. **Stateless Web Crypto Dual Auth with 60-Second Live Roster Re-Hydration:**
   Singers authenticate via Google OAuth 2.0 PKCE or a stateless HMAC-signed 6-digit Email OTP (`Resend` REST API). Sessions are HS256 JWT cookies verified against the cached `Roster` sheet on every request in `src/middleware.ts`, backed by explicit `requireSinger()` / `requireAdmin()` checks in every protected route handler.
3. **Zero Custom Payment Math & Strict Secret Isolation:**
   Ticketing uses Ticket Tailor embeds/API; donations use Little Green Light Forms; mailing lists live solely in MailerLite. Privileged API keys and webhook secrets are bound strictly as Cloudflare Worker secrets and are never read from the shared `Config` Google Sheet.

## Consequences
- **Positive:** Zero database cost or hibernation; non-technical board members edit copy, rosters, and schedules directly in Google Workspace; deleted/inactive singers lose portal access within 60 seconds; Worker cold starts remain near 0ms.
- **Trade-offs:** Google Sheets API lacks multi-row ACID transactions (mitigated by uncached primary-key lookups, `409 Conflict` checks on concurrent snack claims, `valueInputOption=RAW` formula-injection sanitization, and Zod row-level `.safeParse()` warnings surfaced to admins).
- **Guardrails:** Enforced mechanically by `tests/invariants/architecture.test.ts` and `tests/invariants/security.test.ts`.
