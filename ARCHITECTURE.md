# Kantorei Architecture Map

Astro 5 (`output: 'server'`, `@astrojs/cloudflare`) + React 19 islands + Tailwind CSS v4 on Cloudflare Workers. Public marketing site + authenticated Singer Portal backed by Google Sheets, Google Drive Shared Drive, Resend, Ticket Tailor, Little Green Light, and MailerLite.

## Module Taxonomy & Dependency Direction

```text
src/pages/** (Astro SSR pages + /api/* JSON routes) + src/middleware.ts
       │
       ├──▶ src/components/** (Astro + React islands; ZERO provider imports)
       ├──▶ src/lib/auth.ts, cache.ts, env.ts (runtime primitives & guards)
       ├──▶ src/lib/providers/** (external HTTP/REST adapters)
       │       ├── google/       (Sheets v4, Drive v3, OAuth PKCE, Calendar, demo fixtures)
       │       ├── email/        (Resend transport, absences, OTP/welcome, auditions)
       │       ├── tickettailor/ (Events API v1 + checkout/partner URL resolver)
       │       ├── mailerlite.ts (MailerLite v2 subscriber sync)
       │       └── media.ts      (YouTube RSS + Instagram showcase)
       ├──▶ src/lib/domain/** (100% pure logic: Zod schemas, dates, program builder, sanitize, SEO, .ics)
       └──▶ src/types/{portal,public,schedule,seating}.ts (leaf types + pure type guards)
```

## Enforced Structural Rules (`tests/invariants/`)
- **Leaf Types:** `src/types/*` never imports from `src/lib/*`, `src/components/*`, or `src/pages/*`.
- **Pure Domain:** `src/lib/domain/*` never imports `src/lib/providers/*` and never calls `fetch()`.
- **UI Isolation:** `src/components/*` never imports `src/lib/providers/*`; zero inline `style=` in UI files; all `animate-spin` paired with `motion-reduce:animate-none`.
- **No Barrel Cascades / No Node SDKs:** Zero `export *` re-export barrels and zero `node:*` imports in Worker-bundled `src/`.
- **Defense-in-Depth Auth:** `src/middleware.ts` gates `/portal/*` and `/api/*` with 60s cached `Roster` verification, AND every non-allowlisted `/api/*` and `/portal/*` route explicitly calls `requireSinger()` or `requireAdmin()` (`src/lib/auth.ts`). `DEV_PREVIEW_BYPASS` is strictly gated by `import.meta.env.DEV === true`.
- **Secret Isolation:** API keys and webhook secrets come strictly from Worker env/secrets — never from the shared `Config` Google Sheet.

## Deep Documentation & ADRs
- [docs/architecture.md](./docs/architecture.md) — Subsystems, auth flows, Drive IDOR protection, caching, and primary-key safe sheet writes.
- [docs/sheets-schema.md](./docs/sheets-schema.md) — Canonical Choir Google Sheet tab & column reference + dynamic `{Token}` interpolation.
- [docs/seo-and-ops.md](./docs/seo-and-ops.md) — Environment tiers, CLI scripts, CI/CD, `/api/health`, and `kantorei.net` vs `kantorei.org` SEO disambiguation.
- [docs/adr/0001-sheets-cms-and-edge-auth.md](./docs/adr/0001-sheets-cms-and-edge-auth.md) — Why Google Sheets CMS + stateless Web Crypto edge auth.
- [docs/admin-guide.md](./docs/admin-guide.md) & [docs/production-handover.md](./docs/production-handover.md) — Choir board operations & handover runbooks.
- [docs/contingency-plan.md](./docs/contingency-plan.md) — Bus-factor continuity ladder, Squarespace/portal migration blueprints, and repo decoupling checklist.
