import { createHash } from 'node:crypto'
import { parsePPR, type Sale } from '../src/core/ppr'
import { q } from './db'
import { geocode } from './geocode'

export const COUNTIES = ['Dublin', 'Wicklow', 'Kildare']

const fileUrl = (year: number, county: string) =>
  `https://www.propertypriceregister.ie/website/npsra/ppr/npsra-ppr.nsf/Downloads/PPR-${year}-${county}.csv/$FILE/PPR-${year}-${county}.csv`

/** Download one county-year file from the PSRA site (windows-1252 CSV). */
export async function download(year: number, county: string): Promise<Sale[]> {
  const r = await fetch(fileUrl(year, county), { headers: { 'User-Agent': 'LedgerLens/0.4 (+https://github.com/aa1092547508-hub/ledger-lens)' } })
  if (!r.ok) throw new Error(`PSRA ${county} ${year}: HTTP ${r.status}`)
  const text = new TextDecoder('windows-1252').decode(await r.arrayBuffer())
  return parsePPR(text)
}

const idOf = (s: Sale) => createHash('sha1').update(`${s.date}|${s.address.toLowerCase()}|${s.price}`).digest('base64url').slice(0, 20)

/** Insert sales in batches; existing rows are kept. Returns the number of new rows. */
export async function store(sales: Sale[]): Promise<number> {
  let added = 0
  for (let i = 0; i < sales.length; i += 1500) {
    const b = sales.slice(i, i + 1500)
    const rows = await q<{ n: number }>(
      `with ins as (
         insert into ppr (id, sale_date, address, county, eircode, area, price, new_build, not_full)
         select * from unnest($1::text[], $2::date[], $3::text[], $4::text[], $5::text[], $6::text[], $7::int[], $8::bool[], $9::bool[])
         on conflict (id) do nothing returning 1)
       select count(*)::int as n from ins`,
      [b.map(idOf), b.map(s => s.date), b.map(s => s.address), b.map(s => s.county), b.map(s => s.eircode), b.map(s => s.area), b.map(s => s.price), b.map(s => s.newBuild), b.map(s => s.notFull)])
    added += rows[0]?.n || 0
  }
  return added
}

/** Geocode the busiest areas that have no cached coordinates yet, within a time budget. */
export async function geocodeAreas(budgetMs = 20_000): Promise<number> {
  const start = Date.now()
  const areas = await q<{ area: string; county: string }>(
    `select area, min(county) as county from ppr
      where sale_date > now() - interval '24 months'
        and lower(area || ', ' || county || ', ireland') not in (select q from geocache)
      group by area order by count(*) desc limit 250`)
  let n = 0
  for (const a of areas) {
    if (Date.now() - start > budgetMs) break
    const query = /^dublin \d/i.test(a.area) ? `${a.area}, Ireland` : `${a.area}, ${a.county}, Ireland`
    const p = await geocode(query)
    // also store under the canonical key so the lookup above finds it
    await q('insert into geocache (q, lat, lng) values ($1, $2, $3) on conflict (q) do nothing', [`${a.area}, ${a.county}, ireland`.toLowerCase(), p?.lat ?? null, p?.lng ?? null])
    n++
  }
  return n
}

export async function setMeta(key: string, value: string) {
  await q('insert into meta (key, value, at) values ($1, $2, now()) on conflict (key) do update set value = excluded.value, at = now()', [key, value])
}
export async function getMeta(key: string): Promise<{ value: string; at: string } | null> {
  const [m] = await q<{ value: string; at: string }>('select value, at from meta where key = $1', [key])
  return m || null
}

/** Busy areas (≥3 sales in 24 months) that still have no coordinates. */
export async function pendingAreas(): Promise<number> {
  const [r] = await q<{ n: number }>(
    `select count(*)::int as n from (
       select area, min(county) as county from ppr where sale_date > now() - interval '24 months'
        group by area having count(*) >= 3) a
      where lower(a.area || ', ' || a.county || ', ireland') not in (select q from geocache)`)
  return r?.n || 0
}
