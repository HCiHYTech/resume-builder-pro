# WORKLOAD — resume-builder-pro: Solo Standard findings that need Dan (2026-12-04)

Source: SP-RB-02 review (branch `sp-rb-02-solo-standard`). Everything a script or agent could fix landed in that branch. The items below need a human decision, an account action, or their own Sprint Pack.
Linear: connector unavailable this session. A ticket is still needed on the **AifriendDan** team (product ships on resume.aifrienddan.com). See the fallback note `AArtifacts/LINEAR_FALLBACK_SP-RB-02_2026-12-04.md`.

## Needs Dan — 15 minutes each

1. **Repo is public, and personal documents are in its git history.** `HCiHYTech/resume-builder-pro` returns HTTP 200 without a login. 101 files under `Resume Builder.BAD/` were committed: résumés, cover letters, a welcome letter, a recommendation PDF. SP-RB-02 untracks and ignores them; they stay on disk. They remain in every past commit.
   *Decide:* make the repo private (fastest) and/or purge history (`git filter-repo`, then force-push; destructive, so only Dan runs it).
   *Done when:* `curl -s -o /dev/null -w "%{http_code}" https://github.com/HCiHYTech/resume-builder-pro` returns 404, or `git log --all -- "Resume Builder.BAD"` is empty.
2. **The default résumé ships your personal phone and email to every visitor.** `DEFAULT_RESUME` in `components/ResumeBuilder.tsx` hard-codes your name, phone, Gmail, LinkedIn and work history. Every first-time visitor to the public site sees them, and Word/PDF export includes them.
   *Decide:* keep it (personal tool), or swap in a neutral sample.
   *Done when:* the decision is recorded, plus a PR if swapping.
3. **Branch protection.** CI now exists, but nothing on GitHub enforces it. In GitHub → Settings → Branches → `main`: require a PR, and require status check `Lint, typecheck, test, build`.
   *Done when:* a direct push to `main` is rejected.
4. **Brand drift.** resume.aifrienddan.com is AiFriendDan, but the UI is navy/gold with violet AI accents. The workspace policy bans navy and purple for AiFriendDan.
   *Decide:* rebrand to black/red/white + Poppins (its own pack, via `brand-detail-guard`), or rule that this product is exempt.

## Next Sprint Packs (scoped, not started)

5. **SP-RB-03: abuse protection on AI routes.** `/api/enhance|import|tailor|cover-letter|save` have no auth and no rate limit, so anyone can burn Anthropic credits. Options: Vercel Firewall rate-limit rule (no code), or Upstash-backed per-IP limiter. A cost incident is possible today.
6. **SP-RB-04: Next 14 → 16 upgrade.** It's the only fix for the remaining audit findings: 1 critical (`next`), 8 high, 1 moderate, all needing a semver-major bump of `next`/`eslint-config-next`/`prisma`. CI's audit job reports these but doesn't block until this lands; then remove its `continue-on-error`.
7. **Observability.** Sentry (pattern exists in `reconcile--ai`) plus an uptime check on resume.aifrienddan.com.
8. **Product honesty in AI Tailor.**
   - "Apply Improvements" overwrites the current score with the AI's *predicted* score and shows a canned "Great job!" message.
   - `suggested_bullet_improvements` comes back from the API but is never displayed or applied.
   - The Classic and ATS templates are unreachable because there's no template picker.
   *Decide:* fix or remove each.

## Verification not done this session

- **Real browser click-through.** No browser automation was available. The UI was verified by rendering the real component in jsdom (15 interaction tests) plus a live `next start` HTTP probe. Drag-and-drop was not exercised in a real browser (still open from v1.1.0).
- **Live Claude calls.** Not made, to avoid spending credits. Routes were tested with Claude mocked. Check one AI action on the Vercel Preview URL before merging.
