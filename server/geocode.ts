import { q } from './db'

/* OpenStreetMap Nominatim: max 1 request per second, identified User-Agent, results cached forever.
   https://operations.osmfoundation.org/policies/nominatim/ */

const UA = 'LedgerLens/0.4 (+https://github.com/aa1092547508-hub/ledger-lens)'
let last = 0

export interface Point { lat: number; lng: number }

export async function geocode(query: string): Promise<Point | null> {
  const key = query.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 300)
  if (!key) return null
  const [hit] = await q<{ lat: number | null; lng: number | null }>('select lat, lng from geocache where q = $1', [key])
  if (hit) return hit.lat == null || hit.lng == null ? null : { lat: hit.lat, lng: hit.lng }
  const wait = last + 1100 - Date.now()
  if (wait > 0) await new Promise(r => setTimeout(r, wait))
  last = Date.now()
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=ie&q=${encodeURIComponent(query)}`
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en' } })
  if (!r.ok) return null // transient: do not cache
  const [first] = (await r.json()) as { lat: string; lon: string }[]
  const p = first ? { lat: Number(first.lat), lng: Number(first.lon) } : null
  await q('insert into geocache (q, lat, lng) values ($1, $2, $3) on conflict (q) do nothing', [key, p?.lat ?? null, p?.lng ?? null])
  return p
}
