# Repository Engineering Standards (`AGENTS.md`)

**Kantorei** is the Twin Cities choral ensemble's public website and authenticated Singer Portal (`Astro 7` SSR + `React 19` islands + `Tailwind CSS v4` on Cloudflare Workers). Brand palette is light-only Navy / Copper / Ivory (`src/styles/global.css`).

## Architecture & Reference Pointers
- **Map:** [`ARCHITECTURE.md`](./ARCHITECTURE.md) and [`docs/adr/0001-sheets-cms-and-edge-auth.md`](./docs/adr/0001-sheets-cms-and-edge-auth.md)
- **Deep Docs:** [`docs/architecture.md`](./docs/architecture.md), [`docs/sheets-schema.md`](./docs/sheets-schema.md), [`docs/seo-and-ops.md`](./docs/seo-and-ops.md)
- **Procedural Skill:** [`.agents/skills/modify-sheets-schema/SKILL.md`](./.agents/skills/modify-sheets-schema/SKILL.md)

## Hard Invariants
- **Bus-Factor CMS:** Never hardcode choir copy, concerts, board rosters, leadership bios, contacts, or giving tiers—read dynamically from Google Sheets (`docs/sheets-schema.md`) with safe dev/demo fallbacks.
- **Secret & PII Isolation:** Never read API keys or webhook secrets from the shared `Config` Google Sheet (Worker secrets only). Never commit `.env`, `.env.*`, `.dev.vars`, real personal emails, or non-fictional phone numbers in code, fixtures, or tests.
- **Defense-in-Depth Auth:** Every non-allowlisted `/api/*` and `/portal/*` handler must call `requireSinger()` or `requireAdmin()` (`src/lib/auth.ts`). Never gate or bypass `DEV_PREVIEW_BYPASS` outside `isDevPreviewEnabled()` (`import.meta.env.DEV === true`).
- **Layer Boundaries & Workers Runtime:** Keep `src/types/*` leaf-only, `src/lib/domain/*` pure (no `fetch()`, no `providers/`), `src/components/*` isolated from `src/lib/providers/*`, zero `export *` barrels, and zero Node-only SDKs in Worker-bundled `src/`.
- **UI & File Hygiene:** Zero inline `style=` in UI files, pair every `animate-spin` with `motion-reduce:animate-none`, pair every `outline-none` with a focus ring, keep mobile touch targets `>=44px` and inputs `>=16px` (`text-base`), preserve Navy/Copper/Ivory WCAG 2.1 AA contrast (`tests/invariants/ui-hygiene.test.ts`), zero explicit `any`, and keep `src/` files `<= 400` logical lines target / `<= 750` logical lines hard ceiling.

## Required Verification
Run one command before committing or opening a PR (Node 24 per `.node-version`):
- Inner loop: `npm run verify:fast` (`lint`, `typecheck`, `check:standards`, `check:dead-code`, `check:deps`, `test`)
- Pre-PR / pre-deploy: `npm run verify` (`verify:fast` + `cf:dry-run`)
