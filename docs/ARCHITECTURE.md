# Architecture

```
src/
  core/        pure TypeScript: types, calculations, CSV / recurring / merchant rules (unit-tested)
  data/        runtime.ts   typed wrappers over the Claude artifact runtime (window.claude.use)
               storage.ts   Storage adapter: ClaudeStorage (artifact db) | MemoryStorage (preview/tests)
               BookProvider React context: subscriptions, optimistic writes, recurring posting
               ai.ts        photo / screenshot / text → draft transactions via the viewer's own Claude
               demo.ts      sample data for local preview
  ui/          kit (Card, Sheet, Seg, Bar, Ring…), charts (Recharts), nav context
  screens/     Overview, Ledger, Assets (+ investments), Goals, Settings
  features/    AddSheet (AI + manual), Forms (edit sheets)
```

Build: Vite + React 19 + Tailwind v4 + Motion + Recharts, bundled by `vite-plugin-singlefile`
into one self-contained `dist/index.html` (no server needed).

## Books and where data lives

| Book | Who | Path prefix |
|---|---|---|
| 我的账本 (artifact owner) | owner only | `` (root; compatible with v0.1) |
| 我的账本 (anyone else) | that person only | `data/users/<viewerId>/main/` |
| 共享账本 | everyone with Contributor access to the link | `shared/main/` |

Database rules declared on the artifact:

```json
{ "db": { "rules": [
  { "path": "", "read": "owner", "write": "owner" },
  { "path": "shared", "read": "interact", "write": "interact" },
  { "path": "data/users/{self}", "read": "interact", "write": "interact" }
] }, "user": {}, "sample": { "images": true }, "dictation": {} }
```

## Document schema (per book)

| Collection | Document |
|---|---|
| `months/YYYY-MM` | `{ month, tx: [{ id, date, type: income|expense, cat, amount>0, note, src: manual|csv|ai|recurring }] }` |
| `accounts/<id>` | `{ name, kind: cash|saving|invest|pension|debt, balance, note, updated }` (debt positive) |
| `snapshots/YYYY-MM` | `{ month, net, assets, debts, byKind, at }` written whenever a balance is saved |
| `goals/<id>` | `{ name, target, saved, deadline: YYYY-MM, note }` |
| `holdings/<id>` | `{ ticker, name, shares, cost, price, currency, updated }` |
| `rules/<id>` | `{ name, type, cat, amount, day 1-28, start YYYY-MM, end?, active }` — posts `r-<id>-<YYYY-MM>` idempotently |
| `merchants/<id>` | `{ match, cat }` — substring → category for imported / AI rows |
| `budget/main` | `{ income, cats: { 类别: 月预算 } }` |
| `reports/YYYY-MM` | `{ month, body, at }` — written by the monthly Claude review |

Category `转账` is excluded from income/expense; `未分类` marks rows waiting for review.

## Self-hosted web app (v0.3)

```
app/            Next.js App Router: layout, client-only page, manifest, API routes
server/         db.ts (Neon, schema auto-created) · auth.ts (scrypt + HMAC cookie) · http.ts
src/web/        WebApp (login → app) · http.ts (HttpStorage, httpSample, webDictation)
```

Tables: `users`, `books (owner_id, personal)`, `members (book_id, user_id, role)`,
`docs (book_id, path, data jsonb)`. `docs` stores exactly the document paths listed above, so the
client code is identical in both builds; `HttpStorage` refreshes on focus and every 20 s.

| Env var | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | Neon connection string (set by the Vercel ↔ Neon integration) |
| `AUTH_SECRET` | recommended | signs session cookies (falls back to a hash of DATABASE_URL) |
| `ANTHROPIC_API_KEY` | for AI | receipt / screenshot / text extraction |
| `ANTHROPIC_MODEL`, `ANTHROPIC_MODEL_QUICK` | no | override models |

## Home buying (v0.4)

Book documents: `listings/<id>` (address, area, price, priceHistory, beds, sqm, ber, type, status, lat/lng, viewings[]) and
`developments/<id>` (name, developer, area, priceFrom/To, launch, status, htb, lat/lng).

Server tables (shared, public data): `ppr` (Residential Property Price Register rows; new homes stored VAT-inclusive),
`geocache` (Nominatim results), `meta` (last sync). Routes: `/api/ppr/sync` (weekly cron, Monday 05:17 UTC),
`/api/ppr/upload`, `/api/ppr/areas`, `/api/ppr/sales`, `/api/geocode`. Optional env `CRON_SECRET` locks the cron route.

Listings are never scraped from property portals: Daft's API is offered to commercial partners, and portal terms
generally prohibit automated extraction. New listings arrive through the portals' own saved-search email alerts.

## Original porting notes

Everything in `core/` and `ui/` is framework-agnostic. To self-host:
1. Implement `Storage` against your backend (e.g. Postgres via an API route, or Supabase realtime).
2. Replace `data/ai.ts`'s `sample` call with a server route that calls the Anthropic API.
3. Replace `user` with your auth provider's user id; books map to rows with an owner/members ACL.
