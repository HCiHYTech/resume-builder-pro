# Sprint Pack SP-RB-02 — Solo Engineering Standard baseline

**Project:** resume-builder-pro (resume.aifrienddan.com) · **Team:** AifriendDan
**Branch:** `sp-rb-02-solo-standard` · **Opened:** 2026-12-04
**Authorized by:** Dan, in session: "Review, test, lint, optimize, verify all functions of code" + "Implement the Solo Standard"
**Standard:** Solo Engineering Standard v1.0, Stage 5 baseline controls (CI gates, security baseline, release/rollback plan, observability, recovery path), piloted in `reconcile--ai/`.

## Stage 2 — proved it doesn't exist (2026-12-04)

- `main` (b91f39b) has no lint config, no tests, no `.github/`, and no `lint`/`test`/`typecheck` scripts. `next build` reports "Linting…", but there is no ESLint config, so nothing is checked.
- Other branches: `chore/dev-config-anthropic-test` = main; `docs/changelog-v1.1.2` = CHANGELOG only. Neither has CI or test work.
- Baseline: `tsc --noEmit` passes (`strict: false`), `npm run build` passes, `npm audit` = 12 vulns (1 critical `next`, 9 high, 2 moderate).

## Task 1 — Lint + typecheck gates

ESLint (`next/core-web-vitals`) plus `npm run lint` and `npm run typecheck` scripts. Fix every finding.
**AC:** `npm run lint` exits 0 with zero warnings. `npm run typecheck` exits 0.

## Task 2 — Correctness fixes found in review

- State updates mutate React state in place (`{ ...resumeData }` followed by nested `push`/`splice`/assignment). Replace with a deep-clone commit helper.
- Import discards parsed `education`. Apply it.
- `app/api/page.jsx` posts the wrong field names to `/api/tailor`, so it always returns 400. It duplicates `/resume`. Delete it and `app/api/layout.jsx`.
- `/api/ats` is an unused stub that returns a hard-coded 70. Delete it.
- Turning auto-save back on does not save pending edits. Fix.
- dnd-kit hydration id mismatch (logged in v1.1.0). Fix with a stable `DndContext` id.
- Unused `Script` import in `app/layout.jsx`. Remove.
- `.env.example` documents `DATABASE_URI` while Prisma reads `DATABASE_URL`, plus unused Payload CMS vars. Correct it.

**AC:** Each item is covered by a unit test or a build/route check listed in the CHANGELOG.

## Task 3 — API security baseline

- Shared request helpers: malformed JSON returns 400, not 500. Type checks and size caps on every field. Missing `ANTHROPIC_API_KEY` returns 503 on all four AI routes.
- Stop logging résumé/JD content and raw model output (`/api/tailor` logged both). Stop returning raw `error.message` to clients.
- `/api/save`: validate types and cap the payload size.

**AC:** Route tests cover 400 (bad JSON, missing field, oversize), 503 (no key), 200 (mocked Claude), 500 (model failure without leaking internals).

## Task 4 — Optimize

- Preview templates are inner components re-created every render, so the whole preview remounts on every keystroke. Render them as plain functions instead.
- `exportToPDF` injects a duplicate copy of the print CSS that is already in the component. Remove it.
- Word export never revokes its object URL. Revoke it.
- Move pure résumé logic out of the 1,270-line component into `lib/resume-model.ts` so it can be tested.

**AC:** Build passes. First Load JS for `/` does not grow. Model logic has unit tests.

## Task 5 — Tests + CI

Vitest unit tests for `lib/` and the route handlers (Anthropic mocked, no network). `.github/workflows/ci.yml` runs `npm ci` → lint → typecheck → test → build → audit on every PR and every push to main.
**AC:** `npm test` passes locally. The CI file is valid YAML and runs the same commands that pass locally.

## Task 6 — Ops docs + paper trail (Stages 5–6)

`OPERATIONS.md`: release, rollback, observability, recovery, security baseline. CHANGELOG entry. Findings that need Dan go in a `WORKLOAD_` file, dual-written to `project_workloads/`. Linear fallback goes in `AArtifacts/` if the connector is unavailable.
**AC:** All files exist. The mirror sync was run.

## Out of scope (parked, listed in the findings workload)

Next 14 → 16 upgrade (the only fix for the critical audit advisory), auth and rate limiting on the AI routes, brand redesign, purging git history, repo visibility, and the personal data in the default résumé.
