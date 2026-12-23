## Summary
<!-- 2–4 concise bullets explaining what changed and why. -->
- 

Closes #

## Verification
- [ ] `npm run verify` passed (lint, typecheck, `check:standards`, `check:dead-code`, `check:deps`, tests, `cf:dry-run`)
- [ ] Targeted behavioral tests added or updated and passing
- [ ] Zero hardcoded choir CMS copy, zero real personal PII, and zero tracked secrets (`.env`, `.env.*`, `.dev.vars`)

## Risk & Boundary Check
- [ ] All changes stay strictly within the issue's `In scope` files (zero `Out of scope` edits)
- [ ] No unintended edits to sensitive paths (`src/lib/auth.ts`, `/api/*` or `/portal/*` auth guards, `wrangler.jsonc`, `.github/workflows/`, secrets)
- [ ] `docs/sheets-schema.md` or `ARCHITECTURE.md` updated if Sheets schema or boundaries changed

## Preview & Screenshots
<!-- Link Cloudflare Preview URL and attach desktop + mobile (`390x844`) Light-theme screenshots from `browser-verify` (Kantorei is light-only Navy / Copper / Ivory) if UI changed; write "N/A — backend/config only" otherwise. -->
