---
name: Product Spec
about: Concise 1-page PM decision brief before slicing into agent-ready vertical tasks
title: "[Spec] "
labels: ["spec"]
assignees: []
---

## Problem & User Outcome
<!-- What audience, donor, or Singer Portal pain/opportunity are we solving, and what observable behavior improves? -->

## Non-Goals
<!-- Explicitly list what we are NOT building in this iteration to prevent scope creep. -->
- 

## Domain & Brand Constraints
<!-- Reference applicable repo guardrails: Bus-Factor Google Sheets CMS (`docs/sheets-schema.md`), defense-in-depth auth (`requireSinger()`/`requireAdmin()`), light-only Navy / Copper / Ivory WCAG 2.1 AA contrast, and `AGENTS.md` layer boundaries. -->
- 

## AI Restraint Check
<!-- Zero-AI-by-default: explain why deterministic logic/UI is sufficient, OR justify why an LLM is strictly necessary and what evals guard it. -->
- **Requires AI / LLM?** No / Yes (justification):
- **Deterministic alternative considered:**

## Executable Evals / Acceptance Criteria
<!-- Concrete failing unit, auth, or UI-hygiene tests that define "done". -->
- [ ] 
- [ ] 

## Vertical Slice Plan
<!-- 2–5 conflict-free slices with disjoint file ownership (zero parallel edits to `wrangler.jsonc`, `package.json`, `src/lib/auth.ts`, or `docs/sheets-schema.md`). -->
1. **Slice 1 (Foundation / Contract):** <!-- issue link once created -->
2. **Slice 2:** <!-- issue link once created -->
3. **Optional 2-Variant UX Spike:** Needed / Not needed
