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

React 19 · TypeScript · Tailwind CSS v4 · Motion · Recharts · Vite (single-file build) · Vitest.

Runs as a [Claude artifact](https://claude.ai) using the artifact runtime's database, user, sample (AI) and dictation
capabilities. The storage and AI layers are adapters, so the same UI can run on your own backend — see
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Develop

```bash
npm install
npm run dev        # local preview with sample data (no Claude runtime → demo mode)
npm test           # unit tests for the core logic
npm run build      # → dist/index.html, one self-contained file
```

## Project docs

- [Product requirements & roadmap](docs/PRD.md)
- [Architecture & data model](docs/ARCHITECTURE.md)
- [Changelog](CHANGELOG.md)

## License

MIT — https://github.com/aa1092547508-hub/ledger-lens
