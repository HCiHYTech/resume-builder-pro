# Resume Builder Pro

Next.js 14 résumé builder with Claude-powered bullet enhancement, résumé import, ATS tailoring, and cover letters. Live at https://resume.aifrienddan.com.

## Develop

```bash
cp .env.example .env.local   # then fill in ANTHROPIC_API_KEY and DATABASE_URL
npm ci
npm run dev
```

## Quality gate (same as CI)

```bash
npm run ci   # lint → typecheck → test → build
```

| Script | What it does |
|---|---|
| `npm run lint` | ESLint (`next/core-web-vitals`), zero warnings allowed |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest: `lib/` logic, every API route (Claude/Prisma mocked), UI in jsdom |
| `npm run build` | `prisma generate && next build` |

## Layout

- `components/ResumeBuilder.tsx`: the app (editor, live preview, PDF/Word export)
- `lib/resume-model.ts`: pure résumé logic (load, import, tailor, reorder), unit-tested
- `lib/api.ts`: shared request validation and error handling for API routes
- `app/api/*`: `enhance`, `import`, `tailor`, `cover-letter` (Claude), `save` (Prisma)

Release, rollback, observability, and security baseline are in [OPERATIONS.md](OPERATIONS.md).
