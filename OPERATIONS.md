# Operations — resume-builder-pro

Stage 5 baseline controls under the Solo Engineering Standard. Each item reads **in place** (exists and was verified) or **gap** (not yet built, tracked in `WORKLOAD_SOLO_STANDARD_FINDINGS_2026-12-04.md`).

## Where it runs

- Production: `https://resume.aifrienddan.com`. Vercel project `resume-builder-pro`, scope `hchy`.
- Build: `npm run build` (`prisma generate && next build`), Node 22.
- Env vars (Vercel, Production + Preview): `ANTHROPIC_API_KEY`, `DATABASE_URL`. See `.env.example`.

## Repo governance

| Control | Status |
|---|---|
| All changes go through a PR. No direct pushes to `main`. | Workspace policy. **Gap:** not enforced by GitHub branch protection. |
| Required checks before merge | **Gap:** CI exists (`.github/workflows/ci.yml`). Mark the `Lint, typecheck, test, build` job as required in branch protection. |

## CI gates (`.github/workflows/ci.yml`), on every PR and every push to `main`

1. `npm run lint`: ESLint `next/core-web-vitals`, zero warnings allowed.
2. `npm run typecheck`: `tsc --noEmit`.
3. `npm test`: Vitest. Model logic, every API route (Claude and Prisma mocked, no network), and the `ResumeBuilder` UI rendered in jsdom.
4. `npm run build`.
5. `npm audit --omit=dev --audit-level=high`: reports only, **does not block yet**. The open advisories need the Next 16 upgrade.

Run the same gate locally: `npm run ci`.

## Security baseline

- **In place:**
  - Every API route validates its JSON body. Malformed JSON → 400. Wrong type or missing field → 400. Oversize field → 413. No AI key configured → 503.
  - Server logs carry route + error name/status only. Résumé text, job descriptions and model output are never logged.
  - Clients get generic 500 messages, never internal error text.
- **Gap:** the AI routes and `/api/save` have no auth and no rate limit. Anyone can call them and spend Anthropic credits or write DB rows. Highest-priority follow-up.
- **Gap:** the repo is public. Personal documents were committed in the past. They are now untracked and ignored, but they remain in git history.

## Release

1. Branch `sp-…` → PR → CI green → merge (the gate).
2. Vercel deploys `main` to production automatically. Every PR gets a Preview URL; check it before merging.
3. After a production deploy, run a smoke test:
   - `GET /` → 200.
   - `POST /api/enhance` with body `{}` → 400 `text is required.`
   - Edit a field, reload, and confirm the edit persisted.

## Rollback

- **Fastest:** in the Vercel dashboard → Deployments, open the last good production deployment → **Promote to Production**. Or, with the CLI, `vercel rollback` from the repo root (scope `hchy`).
- **Code:** revert the merge commit on a new branch → PR → merge.
- No DB migrations exist yet, so rollback needs no data step.

## Observability

- **In place:** Vercel runtime logs. Every API failure logs one line: `[route] ErrorName (status N): message`.
- **Gap:** no error tracking or alerting (Sentry, as in `reconcile--ai`), and no uptime check on `resume.aifrienddan.com`.

## Runbook: "AI features are temporarily unavailable"

Every AI failure response carries a `code`. The Vercel runtime log line for the same request starts with `[route] <code> — <fix hint>`.

| `code` | Cause | Fix |
|---|---|---|
| `ai_billing` | Anthropic credit balance too low (the v1.1.2 outage) | Anthropic console → the resume-builder-pro workspace → add credits |
| `ai_auth` | Key revoked or invalid, or **created without a workspace selected** (also v1.1.2) | Regenerate the key **with the workspace selected** → update `ANTHROPIC_API_KEY` in Vercel (Production + Preview) and `.env.local` → redeploy |
| `ai_rate_limited` / `ai_overloaded` | Anthropic is busy | Usually transient. If it persists, check status.anthropic.com |
| `internal` | Anything else | Read the log line: error name, status, message |
| HTTP 503 with no `code` | `ANTHROPIC_API_KEY` is not set at all | Set it in Vercel and redeploy |

## Recovery

- Résumé data lives in each user's browser `localStorage` (`dan-resume-data`). The server holds no copy, so a server outage loses no user data. A user who clears their browser loses theirs. Word/PDF export is the user's backup.
- `/api/save` rows live in Neon Postgres (`Resume` table). Use Neon point-in-time restore. Retention depends on the Neon plan. **Gap:** no restore has been tested.
