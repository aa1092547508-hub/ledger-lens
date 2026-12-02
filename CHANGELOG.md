# Changelog

## 0.4.0 — 2026-12-02
- 买房 section: map of watched listings (asking price pins), new developments and official sold prices by area
- Listings with status, price history, €/m², comparison with the area's median sold price
- Viewing scorecards (7 criteria, 1–5) and a side-by-side comparison table
- New-homes tracker and "new-build sales hot spots" from the Property Price Register
- Weekly Vercel cron imports the Residential Property Price Register (Dublin, Wicklow, Kildare) with CSV upload fallback; areas geocoded via OpenStreetMap Nominatim (cached, 1 req/s)
- Links and setup tips for Daft / MyHome saved-search email alerts (no scraping)

## 0.3.0 — 2026-12-02
- Self-hosted web app: Next.js 16 API routes on Neon Postgres, deployable to Vercel
- Email + password accounts (scrypt, signed HttpOnly cookie); a private book per user
- Shared books with members invited by email; JSON import from the Claude version
- AI quick-add through a server route calling the Anthropic API (`ANTHROPIC_API_KEY`)
- Browser speech recognition for voice entry; installable PWA (manifest + icons)

## 0.2.0 — 2026-12-02
- Rewritten in React + TypeScript + Tailwind v4 with Motion animations and Recharts charts
- AI quick-add: receipt photos, bank screenshots, voice and text, with review and duplicate detection
- Recurring income/expense rules; merchant → category rules
- Private book per viewer and a shared book; shareable link
- Mobile tab bar + floating add button; desktop side rail; light and dark themes
- Goals page shows total monthly saving needed vs. recent average savings
- Unit tests for calculations, CSV import, dedupe and recurring posting

## 0.1.0 — 2026-12-02
- Single-page tracker: ledger, accounts and net-worth snapshots, goals, holdings, budget, CSV import
- Monthly Claude review scheduled task
