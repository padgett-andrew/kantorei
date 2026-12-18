---
name: modify-sheets-schema
description: Step-by-step workflow for adding or changing a Choir Google Sheet tab, column, or Config key safely without breaking Bus-Factor maintainability or runtime validation.
---

# Modify Choir Google Sheet Schema

Follow this checklist whenever adding or updating a tab, column, dropdown, or `Config` key in the Choir Google Sheet.

## 1. Update Domain Types (`src/types/`)
- Add/update interfaces or literal union constants in the owning leaf slice (`src/types/portal.ts`, `src/types/public.ts`, `src/types/schedule.ts`, or `src/types/seating.ts`).
- Keep `src/types/*` leaf-only (zero imports from `src/lib/` or `src/components/`).

## 2. Update Zod Row Validators (`src/lib/domain/schemas-*.ts`)
- Update the matching row schema in `src/lib/domain/schemas-portal.ts` or `src/lib/domain/schemas-public.ts`.
- Keep row parsing resilient via `.safeParse()` so blank spacer rows or board typos produce `SheetWarning` diagnostics rather than runtime crashes.
- For new `Config` keys, ensure default fallbacks exist and never read API keys or webhook secrets from the `Config` tab (Worker secrets only).

## 3. Update Google Sheets Provider & Demo Fixtures (`src/lib/providers/google/`)
- Update the reader in `sheets-config.ts`, `sheets-operations.ts`, or `sheets-public.ts` (and `sheets-warnings.ts` if adding a new tab).
- Update primary-key-safe mutations in `mutations-*.ts` if writable: always do an uncached key lookup first, sanitize cells via `sanitizeSheetValues()`, use `valueInputOption=RAW`, and call `invalidateCacheTag(...)`.
- Update mock fixtures in `demo-*.ts` using strictly fictional `@example.com` emails and `612-555-01XX` phone numbers (zero real PII).

## 4. Update Provisioning Script & Documentation
- Update `scripts/init-sheets.mjs` with canonical headers, column widths, and dropdown data validations so `npm run init:sheets` provisions the schema idempotently.
- Update `docs/sheets-schema.md` with the exact column letters, headers, examples, and rules.

## 5. Verify
- Add or update schema/mutation unit tests in `tests/schemas.test.ts` or `tests/invariants/security.test.ts`.
- Run `npm run verify` (`lint`, `typecheck`, `check:sizes`, `test`, `cf:dry-run`) and confirm 100% pass.
