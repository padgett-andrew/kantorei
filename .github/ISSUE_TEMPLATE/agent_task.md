---
name: Agent Task
about: Well-scoped vertical slice ready for an autonomous agent or maintainer to implement
title: "[Task] "
labels: ["ready-for-agent"]
assignees: []
---

## Goal & User Outcome
<!-- 1–2 sentences: what concrete public-site or Singer Portal outcome is true when this slice lands? Preserve Bus-Factor CMS (Google Sheets) and defense-in-depth auth invariants. -->

## Behavioral Acceptance Criteria / Evals
<!-- Define concrete, executable checks (Vitest domain/auth/UI-hygiene test or API contract test) -->
- [ ] 
- [ ] 
- [ ] 

## Scope & File Boundaries
<!-- List shared lock files and sibling slice paths under Out of scope; parsed by `agent-prompt-builder.mjs` as a hard forbidden-path guard. -->

**In scope:**
- `src/...`
- `tests/...`

**Out of scope (do not modify):**
- `wrangler.jsonc`
- `package.json`
- `src/lib/auth.ts`
- `.github/workflows/**`

## Verification
- [ ] New or updated behavioral tests pass (zero hardcoded choir CMS copy, zero real PII, `requireSinger()`/`requireAdmin()` enforced)
- [ ] `npm run verify` passes
- [ ] UI verified on desktop + mobile (`390x844`) in Kantorei's light-only Navy / Copper / Ivory palette (if applicable)

## Automerge Eligibility
<!-- Low-risk slices only (`chore`, `drift`, `docs`, or explicit `agent-automerge` opt-in). Changes touching auth, Sheets schema, wrangler, `.github/` workflows, or secrets are ALWAYS ineligible for automerge. -->
- [ ] **Ineligible — human review required** (default; mandatory if touching auth, portal permissions, Sheets schema, wrangler, workflows, or secrets)
- [ ] **Eligible for automerge** (low-risk `chore` / `drift` / `docs` / `agent-automerge` slice with zero sensitive paths)
