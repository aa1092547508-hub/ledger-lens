# LedgerLens · 我的财务看板

An AI-assisted personal finance tracker. Snap a receipt or a screenshot of your banking app and it books
the transactions for you; see where your money goes, track net worth, budgets, savings goals and investments.

一个 AI 辅助的个人记账/理财看板：拍小票或截银行 App 的图就能批量入账；看清钱花在哪、净资产怎么变、目标还差多少。

## Features

- **AI quick-add** — receipt photos, bank-app screenshots (several at once), voice or free text → reviewed drafts → booked. Duplicate detection.
- **Charts** — net-worth trend, monthly spend by category, 6-month income vs expense, budget and goal progress.
- **Recurring rules** — rent, salary, subscriptions post themselves each month (idempotent).
- **Merchant rules** — categorise a merchant once, future imports follow.
- **Bank CSV import** — Revolut, AIB, BOI and similar formats.
- **Goals** — monthly saving needed per goal, and whether your recent savings keep up.
- **Private and shared books** — everyone who opens the link gets a private book; a shared book for family.
- **Monthly review** — a scheduled Claude task reads the data, categorises leftovers and writes a report into the app.

## Stack

React 19 · TypeScript · Tailwind CSS v4 · Motion · Recharts · Next.js 16 · Neon Postgres · Vite (artifact build) · Vitest.

Runs as a [Claude artifact](https://claude.ai) using the artifact runtime's database, user, sample (AI) and dictation
capabilities. The storage and AI layers are adapters, so the same UI can run on your own backend — see
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Deploy your own (Vercel + Neon)

1. Fork this repo and import it in [Vercel](https://vercel.com/new) (framework: Next.js, no settings needed).
2. In the Vercel project: **Storage → Create Database → Neon**, connect it to the project. This sets `DATABASE_URL`.
3. Optional, for AI quick-add: add `ANTHROPIC_API_KEY` (from console.anthropic.com) under **Settings → Environment Variables**.
4. Recommended: add `AUTH_SECRET` (any long random string) to sign session cookies.
5. Redeploy. Tables are created automatically on first request. Open the site, register, and on your phone use *Add to Home Screen*.

Two builds share the same UI:

| Build | Command | Backend |
|---|---|---|
| Web app (Next.js) | `npm run build` | Postgres (Neon) via API routes, email + password login, books shared by invite |
| Claude artifact | `npm run build:artifact` | Claude artifact runtime (db, user, sample, dictation) → single `dist/index.html` |

## Develop

```bash
npm install
npm run dev            # Next.js dev server (needs DATABASE_URL in .env.local)
npm run dev:artifact   # artifact build preview with sample data (demo mode)
npm test               # unit tests for the core logic
npm run build          # Next.js production build
npm run build:artifact # → dist/index.html, one self-contained file
```

## Project docs

- [Product requirements & roadmap](docs/PRD.md)
- [Architecture & data model](docs/ARCHITECTURE.md)
- [Changelog](CHANGELOG.md)

## License

MIT — https://github.com/aa1092547508-hub/ledger-lens
