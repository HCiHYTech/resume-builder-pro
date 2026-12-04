# Changelog

## [v1.2.0] — 2026-12-04

**Task:** SP-RB-02 — full review, test, lint, optimize, and verify pass, plus Solo Engineering Standard Stage 5 baseline (`SPRINT_PACK_SP-RB-02_SOLO_STANDARD.md`).
**Branch:** `sp-rb-02-solo-standard`
**Status:** Implemented and verified locally. Not merged; merge is the gate. Human-only follow-ups are in `WORKLOAD_SOLO_STANDARD_FINDINGS_2026-12-04.md`.

**What changed:**
- **Quality gates (new):**
  - ESLint `next/core-web-vitals`; `npm run lint` allows zero warnings.
  - `npm run typecheck`.
  - Vitest suite: 61 tests across `lib/` logic, every API route (Claude and Prisma mocked), and the real `ResumeBuilder` rendered in jsdom.
  - `npm run ci` runs the full gate.
  - `.github/workflows/ci.yml` runs on every PR and every push to main. The audit job reports but doesn't block until the Next 16 upgrade.
- **Bugs fixed:**
  - Every editor action mutated React state in place: it spread the top level only, then ran `push`/`splice`/assign on nested arrays. Replaced with a deep-clone `commit()` helper.
  - Résumé import parsed education but threw it away. It's applied now.
  - Re-enabling auto-save didn't save edits made while it was off.
  - AI Tailor de-dupes skills case-insensitively (`react` no longer duplicates `React`).
  - dnd-kit hydration id mismatch, open since v1.1.0. Fixed with a stable `DndContext id`.
  - Loading the `/resume-builder` wizard's partial data, or corrupt data, can no longer crash the editor (`hydrateResume`).
- **Dead or broken code removed:**
  - `app/api/page.jsx` + `layout.jsx`: a page at `/api` that sent the wrong field names to `/api/tailor`, so every request returned 400.
  - `/api/ats`: an unused stub that returned a hard-coded 70.
  - Unused `Script` import.
- **API security baseline:**
  - Shared `lib/api.ts`. Malformed JSON → 400 (was 500). Type and length checks on every field (oversize → 413). Missing `ANTHROPIC_API_KEY` → 503 on all four AI routes (previously only tailor checked).
  - `/api/tailor` no longer logs the full model output (which contains résumé content) or returns raw `error.message`.
  - `/api/save` validates its input and caps payload size.
- **Optimizations:**
  - Preview templates are rendered as function calls, not inner `<Components/>`, so the whole preview no longer remounts on every keystroke.
  - PDF export no longer injects a duplicate print stylesheet.
  - Word export revokes its blob URL and sanitizes the filename.
  - Pure logic moved to `lib/resume-model.ts`.
- **Dependencies:**
  - `next` 14.2.33 → 14.2.35 and Prisma 6.19.3 (non-breaking).
  - `@types/node` 20 → 22, to match the Node 22 runtime pinned via `engines`.
  - Audit: 12 → 10 findings. The remainder all need semver-major upgrades.
- **Privacy:** `Resume Builder.BAD/` (101 personal documents: résumés, cover letters, letters) is untracked and gitignored. The files stay on disk. **The repo is public and they remain in git history.** See the findings workload, item 1.
- **Docs:**
  - `OPERATIONS.md`: release, rollback, observability, recovery, security baseline, with gaps marked.
  - README rewritten.
  - `.env.example` now documents the real vars (`DATABASE_URL`, not `DATABASE_URI`; Payload CMS leftovers removed).

**Files touched:** `components/ResumeBuilder.tsx`, `lib/resume-model.ts` (new), `lib/api.ts` (new), `app/api/{enhance,import,tailor,cover-letter,save}/route.ts`, `app/api/{page,layout}.jsx` + `app/api/ats/route.js` (deleted), `app/layout.jsx`, `tests/*` (new), `vitest.config.mts` (new), `.eslintrc.json` (new), `.github/workflows/ci.yml` (new), `package.json`, `package-lock.json`, `.gitignore`, `.env.example`, `README.md`, `OPERATIONS.md` (new), `SPRINT_PACK_SP-RB-02_SOLO_STANDARD.md` (new), `WORKLOAD_SOLO_STANDARD_FINDINGS_2026-12-04.md` (new), `Resume Builder.BAD/**` (untracked).

**Commands run (bash, repo root `C:\Users\danimal\Documents\project_workspace\resume-builder-pro`, portable Node v22.23.5 because Node is not installed on this machine):**
```
npm ci
npm install next@14.2.35 && npm install @prisma/client@6
npm install -D eslint@8 eslint-config-next@14.2.35 vitest@5 @types/node@22 prisma@6 jsdom @testing-library/react@16 @testing-library/dom
npm audit fix
npm run ci        # lint ✔ 0 warnings · typecheck ✔ · 61/61 tests ✔ · build ✔ (/ First Load JS 117 kB, unchanged)
npx next start -p 3412   # live probe: / /resume /resume-builder = 200; /api, /api/ats = 404; bad JSON/missing/oversize = 400/400/413
```
Mutation check: reintroducing the import-education and auto-save bugs made 3 tests fail. Restored, back to 61/61.

**Decisions made:**
- Took Dan's in-session instruction ("review, test, lint, optimize, verify all functions" + "implement the Solo Standard") as approval of this pack's scope. Anything beyond it is parked in the findings workload.
- Long job descriptions are still accepted and truncated to 20k chars (existing behavior). A 100k hard cap rejects only abusive payloads.
- The audit CI job is non-blocking for now. Blocking it would leave CI permanently red until the Next 16 major upgrade.
- No live Claude calls were made (cost). Routes were tested with mocks.

**Follow-ups:** `WORKLOAD_SOLO_STANDARD_FINDINGS_2026-12-04.md`:
- Public repo / history purge.
- Personal data in the default résumé.
- Branch protection.
- Brand drift.
- Rate limiting (SP-RB-03).
- Next 16 upgrade (SP-RB-04).
- Sentry and uptime monitoring.
- AI Tailor score honesty.

Linear ticket pending: connector unavailable. See `AArtifacts/LINEAR_FALLBACK_SP-RB-02_2026-12-04.md`.

**Addendum (same day): merged `origin/main` (v1.1.2 changelog, PR #2) into the branch and acted on its follow-up.**
- v1.1.2 recorded an AI outage: an unscoped key, then an empty credit balance. Both looked like a code bug because every route returned the same generic error. The first cut of this pack's error handling would have kept that blind spot.
- Now `lib/api.ts#classifyProviderError` maps provider failures to a stable `code` with a safe public message: `ai_billing` / `ai_auth` → 503, `ai_rate_limited` → 429, `ai_overloaded` → 503, anything else → `internal` (500). Each one also writes an operator fix-hint to the server log. Public messages carry no key, billing or workspace details.
- The client alerts for Enhance, Cover Letter and Import now show the server's message instead of a fixed string.
- `OPERATIONS.md` gained a runbook table keyed by `code`.
- 21 new regression tests: each of the 5 provider failures × 4 AI routes, plus the generic case. Suite total: 82.
- Resolved the `CHANGELOG.md` merge conflict by keeping both entries, newest first.

## [v1.1.2] — 2026-09-18

**Task:** Fix "Analyze Resume" (and Tailor/Cover Letter/Enhance) failing with a generic "Failed to analyze resume" / "Failed to fetch" error — env config only, no code changes.
**Branch:** `chore/dev-config-anthropic-test` (merged to `main` via fast-forward; also added a VS Code launch config, Claude Code permissions, and an Anthropic SDK smoke test script — unrelated dev tooling bundled in the same branch)
**Status:** Fixed and verified — local dev and production (resume.aifrienddan.com) both confirmed working after billing was resolved.

**Root cause (three stacked issues, found in order):**
1. `.env.local` didn't exist on Dan's machine — an earlier commit ("Deleted .env.local", 2026-02-24) removed it during a secrets cleanup (it had accidentally committed Stripe/Firebase/JWT secrets alongside `ANTHROPIC_API_KEY`), and nothing ever replaced it locally. Every AI route (`/api/import`, `/api/tailor`, `/api/cover-letter`, `/api/enhance`) throws in `lib/anthropic.ts` when the key is empty, caught by each route's try/catch, surfaced to the UI as a generic failure alert.
2. First replacement key was created without a workspace selected in the Anthropic console → API returned `"This API key is not scoped to a workspace"` (400). Regenerating with a workspace selected (`resume.svc`, scoped to the resume-builder-pro workspace) fixed it.
3. Once the key was valid and scoped, both local and production calls failed with `"Your credit balance is too low to access the Anthropic API"` (400) — confirmed via Vercel's `get_runtime_errors` on production traffic, not just local testing. Resolved by adding credits at the Anthropic console for that workspace.

**Files touched:** none in application code. `.env.local` (git-ignored, local machine only) recreated with the new key. No production env var changes were needed — the Vercel-side `ANTHROPIC_API_KEY` was already correctly set and scoped; production was blocked by the same billing issue, not a missing/misconfigured key.

**Commands run (PowerShell — `C:\Users\danimal\Documents\project_workspace\resume-builder-pro`, plus device-bridge shell for diagnostics/merge):**
```
notepad .env.local
npm run dev
git checkout main
git merge --ff-only origin/chore/dev-config-anthropic-test
git push origin main
```

**Decisions made:**
- Did not commit or push the whole-repo line-ending (CRLF/LF) diff discovered on this checkout — it touched every tracked file with no functional change; flagging for Dan to handle deliberately (likely a `core.autocrlf` mismatch) rather than burying it in an unrelated fix.
- Restored `test_anthropic.mjs` after accidentally overwriting its already-committed content with a throwaway debug script of the same name; deleted only the genuinely untracked scratch files (`test_anthropic2.mjs`, `_write_test.txt`).
- Promoted the `chore/dev-config-anthropic-test` preview build straight to production in Vercel (Dan's call), then fast-forward merged the branch into `main` afterward so GitHub history matches what's actually live.

**Follow-ups:**
- Consider documenting "regenerate key → must select a workspace" and "check Anthropic billing balance" as an explicit step in onboarding/runbook notes for this repo, since both were non-obvious failure modes that looked identical to a code bug from the UI's generic error alerts.
- The four AI routes all swallow the real error into a generic message (`'Failed to parse resume'`, etc.) — consider surfacing `error.message` (or at least an error code) to the client so future failures are diagnosable without server log access.

## [v1.1.1] — 2026-07-21

**Task:** SP-RB-01 verification pass — confirm the 2026-07-10 implementation (v1.1.0) actually works, not just that it was committed. No code changes; QA only.
**Branch:** none (verified against `main`; the `sp-rb-01-movable-sections` branch on origin is identical to `main`, safe to delete)
**Status:** Verified — all 7 acceptance items pass; production deployment confirmed live

**What was checked (dev server, real interaction, not code-only):**
1. Drag-to-reorder: simulated a real pointer drag (dnd-kit PointerSensor) dragging Experience over Summary. Confirmed via dnd-kit's own a11y announcement ("Draggable item summary was dropped over droppable area experience") and visible reorder in both the sidebar and Live Preview simultaneously.
2. Identity stayed pinned at position 0 throughout — no drag handle rendered for it, unaffected by the Summary/Experience swap.
3. Refresh persistence: reloaded the page after the drag: Experience/Summary order held, confirming it's real `localStorage` auto-save, not just React state.
4. Additional Links: clicked "+ Add Link", filled Label="GitHub"/URL="github.com/dangarza". Confirmed it rendered in the Live Preview contact block (`linkedin.com/... | github.com/dangarza`) with `https://` auto-prepended on the href and protocol stripped for display text.
5. Empty state: confirmed the pre-link layout showed no extra separator/line — matches "zero visual change" requirement.
6. ATS Tailor: read `applyTailoring()` (`ResumeBuilder.tsx:362-374`) — it spreads `{ ...resumeData }` and only overwrites `summary`/appends `skills`; `sectionOrder` and `additionalLinks` pass through untouched. No snap-back risk.
7. Export freshness: triggered the real Word export (`exportToWord`) by intercepting `URL.createObjectURL` and reading the generated Blob — confirmed it contained the GitHub link and had Experience before Summary in the exported HTML, proving it reads the live `#resume-preview` DOM at click time, not a stale copy. PDF export uses the same `#resume-preview` DOM via print CSS (`exportToPDF`), so the same guarantee applies structurally; couldn't capture actual print dialog output in this environment.

**Also checked (out of sprint scope, per Dan's request):**
- Production status: `resume.aifrienddan.com` returns HTTP 200 and Vercel shows a Ready production deployment from ~11 days ago. The earlier "live: false" flag was stale/wrong, not a real issue.
- Found: the Vercel MCP connector (scoped to team `hchy`) returns zero projects for this repo, even though the `vercel` CLI (same `hchy` scope, logged in as `dangarza-1031`) sees it fine — likely a stale/mismatched MCP auth token, separate from this sprint.

**Environment note:** the Browser pane's visual/pointer-click automation (`computer` tool: screenshot, click, drag) was non-functional this session ("pane not displayed, not compositing frames"). Worked around it by dispatching real `PointerEvent`/`Event` sequences directly via the JS console against the live page — this exercises the actual dnd-kit sensors and React input handlers (not internal state mutation), so it's a legitimate substitute, but it's less conclusive than an actual mouse-driven click test. Recommend a manual once-over in a real browser if that's easy for Dan to do.

**Files touched:** `CHANGELOG.md` only.

**Commands run (PowerShell — `C:\Users\danimal\Documents\project_workspace\resume-builder-pro`):**
```
vercel ls resume-builder-pro
vercel domains inspect resume.aifrienddan.com
Invoke-WebRequest https://resume.aifrienddan.com
```
Dev server run via Claude Browser's `preview_start` (npm run dev -p 3411), stopped at end of session.

**Decisions made:**
- Did not delete the redundant `sp-rb-01-movable-sections` branch (identical to `main`) — flagging for Dan to clean up rather than acting unilaterally on a repo branch.

**Follow-ups:**
- Dan: confirm/reauthorize the Vercel MCP connector if you want Claude to query this project's deployments without shelling out to the CLI.
- Consider a real manual drag-and-drop click-test next time a browser session with working visual automation is available, to fully close out the one soft spot from the original 2026-07-10 session.

## [v1.1.0] — 2026-07-10

**Task:** SP-RB-01 — Movable Sections + Additional Links (sprint pack) + AI provider migration
**Branch:** `sp-rb-01-movable-sections`
**Status:** Implemented, build-verified, partially UI-verified (browser automation tool failed mid-session; drag-and-drop itself not click-tested, keyboard/pointer wiring confirmed present via dnd-kit)

**What changed:**
- Part A — Drag-and-drop résumé section reordering via `@dnd-kit`. `Identity` pinned to position 0 (locked, non-draggable, shown with a lock icon). New `sectionOrder: SectionId[]` field drives the sidebar order, step numbering, "Continue to →" navigation, and all three résumé templates (Modern/Classic/ATS) — each template now maps over `sectionOrder` instead of hardcoding section sequence, so Live Preview/PDF/Word all stay in sync (PDF and Word both export the same rendered preview DOM, so fixing the preview's render order was sufficient for all three outputs). Order persists through the existing `localStorage` auto-save path and is normalized on every load (`normalizeSectionOrder`) to handle legacy data missing the field.
- Part B — "Additional Links" repeater in the Identity tab (GitHub, portfolio, etc.), below LinkedIn. Label + URL per row, quick-pick label suggestions via `<datalist>`, incomplete rows silently skipped in render/export. Links render in the contact block across all three templates, hyperlinked (`https://` prepended for `href`, protocol stripped for display text), matching the existing LinkedIn display style.
- AI provider migration — the four AI routes (`/api/enhance`, `/api/import`, `/api/tailor`, `/api/cover-letter`) were on Groq-hosted Llama models via the `openai` SDK pointed at Groq's base URL. Migrated to native Anthropic Claude (`@anthropic-ai/sdk`, model `claude-haiku-4-5` — Dan's choice, closest cost/speed match to the prior Groq usage). `/api/import` and `/api/tailor` (which need structured JSON) now use `output_config.format: json_schema` for guaranteed-valid schema-conformant output instead of prompt-and-hope JSON parsing. Removed the now-unused `openai` package.

**Files touched:**
- `components/ResumeBuilder.tsx` — sectionOrder/additionalLinks data model, dnd-kit sidebar, template render-contract refactor, Identity form links repeater
- `components/icons.tsx` — added `GripVertical`, `Lock` icons
- `lib/sections.ts` (new) — `SectionId`, `DEFAULT_SECTION_ORDER`, `SECTION_META`, `normalizeSectionOrder`
- `lib/anthropic.ts` (new) — shared Anthropic client, model constant, text-extraction helper
- `app/api/enhance/route.js`, `app/api/import/route.ts`, `app/api/tailor/route.ts`, `app/api/cover-letter/route.ts` — migrated OpenAI/Groq → Anthropic Claude
- `.env.example` — added `ANTHROPIC_API_KEY`
- `package.json` / `package-lock.json` — added `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, `@anthropic-ai/sdk`; removed `openai`

**Commands run (bash — repo root `C:\Users\danimal\Documents\project_workspace\resume-builder-pro`):**
```
npm install @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities
npm install @anthropic-ai/sdk
npm uninstall openai
npx prisma generate
npx next build   (verified clean, both before and after the Claude migration)
npx next dev -p 3411   (manual smoke test)
```

**Decisions made:**
- Discovery (Task 0): everything lives in one file, `components/ResumeBuilder.tsx` (~1080 lines) — sidebar, central state, live preview, PDF/Word export, and the Identity form are all in this single component. **STOP condition triggered**: the three résumé templates (Modern/Classic/ATS) each hardcoded their own section sequence with no shared abstraction — refactored per Task 3's render contract before proceeding.
- PDF/Word export already work by capturing whatever is currently rendered in `#resume-preview` (`window.print()` and an `innerHTML` clone, respectively) — so there was no separate PDF/Word renderer to update; fixing the Live Preview template's render order was sufficient to satisfy "Preview, PDF, and Word all map over [sectionOrder]."
- The existing `/api/save` route (Prisma `Resume` model, `content: Json`) is not called anywhere in `ResumeBuilder.tsx` — the actual "auto-save path" referenced in the sprint pack is `localStorage`. Wired `sectionOrder`/`additionalLinks` into that path; left `/api/save` alone (out of scope, appears to be a stub for a future account-based save feature).
- AI model choice (Haiku 4.5 vs Sonnet 5 vs Opus 4.8) was ambiguous from the sprint pack, so asked Dan directly given the cost spread ($1/$5 vs $3/$15 vs $5/$25 per MTok) — he chose Haiku 4.5.
- Structured JSON output for `/api/import` and `/api/tailor` uses Claude's native `output_config.format: json_schema` rather than a prompt-only "return JSON" instruction — stronger guarantee than the prior Groq/OpenAI `response_format: json_object` approach.
- **Bug found + fixed during manual QA**: the Additional Links label input's `w-40` width class was losing to the shared `inp` constant's `w-full` (Tailwind class-order conflict), squeezing the URL input down to a sliver. Fixed with an `!w-40` important-modifier.

**Follow-ups:**
- Live drag-and-drop was not click-verified — the Claude-in-Chrome browser automation tool errored (`Cannot access a chrome-extension:// URL of different extension`) partway through QA, and the session hit its 5-hour rate limit before it could be retried. Keyboard accessibility wiring (dnd-kit's `aria-describedby`/`useSortable`) is confirmed present in the rendered DOM; Add-Link, order-derived step labels, link persistence through reload, and PDF/Word-via-preview were all confirmed working. **Dan should manually drag a section in the browser once before merging** to close this out.
- A dev-only React hydration console warning (`aria-describedby` id mismatch, "DndDescribedBy-1" vs "DndDescribedBy-0") appeared once — this is a known dnd-kit SSR/React-StrictMode id-counter quirk, not a functional bug (no visible breakage, only a console warning in dev mode). Not investigated further; flagging in case it recurs.
- Dan asked mid-session to also check whether the AI Tailor feature reads `sectionOrder` — it doesn't need to: `applyTailoring()` only overwrites `summary` and appends to `skills` (both spread from `{ ...resumeData }`), so `sectionOrder` and `additionalLinks` pass through untouched. Confirmed no snap-back-to-default-order risk.
- `ANTHROPIC_API_KEY` needs to be set in both local `.env.local` and the Vercel project's environment variables before AI features (`enhance`, `import`, `tailor`, `cover-letter`) will work in this branch — none of them were live-tested against a real key this session.
- Out of scope (per sprint pack, parked): section show/hide toggles, per-template order presets, reordering items within a section, reordering the links themselves.
