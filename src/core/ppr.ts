/* Residential Property Price Register (propertypriceregister.ie) parsing.
   Official sale prices declared to Revenue; new homes are listed excluding 13.5% VAT. */

import { parseCSV, toISODate } from './importing'

export interface Sale {
  date: string // YYYY-MM-DD
  address: string
  county: string
  eircode: string
  area: string
  price: number // VAT-inclusive, comparable across new and second-hand
  newBuild: boolean
  notFull: boolean
}

export const VAT_NEW_HOMES = 0.135

const COUNTY_RE = /^(co\.?\s*|county\s+)?(dublin|wicklow|kildare|meath|wexford|louth|carlow|laois|offaly|westmeath)$/i

/** "12 Oak Dr, Greystones, Co. Wicklow" → "Greystones"; "Apt 3, Sandyford, Dublin 18" → "Dublin 18". */
export function areaOf(address: string, county: string): string {
  const parts = address.split(',').map(s => s.trim()).filter(Boolean)
  const tidy = (s: string) => s.replace(/\s+/g, ' ').replace(/\b(co\.?|county)\s+/i, '').trim()
  for (let i = parts.length - 1; i >= 1; i--) {
    const p = tidy(parts[i])
    if (!p || COUNTY_RE.test(parts[i]) || COUNTY_RE.test(p)) continue
    if (/^\d+[a-z]?$/i.test(p) || p.length < 3) continue
    const m = p.match(/^dublin\s*(\d{1,2}w?)$/i)
    if (m) return `Dublin ${m[1].toUpperCase()}`
    return titleCase(p)
  }
  return titleCase(county)
}

const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, c => c.toUpperCase())

export function money(s: string): number {
  const n = parseFloat(String(s).replace(/[^0-9.]/g, ''))
  return Number.isFinite(n) ? n : 0
}

/** Parse a PPR CSV (already decoded from windows-1252). */
export function parsePPR(text: string): Sale[] {
  const rows = parseCSV(text)
  if (rows.length < 2) return []
  const h = rows[0].map(x => x.trim().toLowerCase())
  const col = (k: string) => h.findIndex(x => x.startsWith(k))
  const di = col('date of sale'), ai = col('address'), ci = col('county'), ei = col('eircode'), pi = col('price')
  const nf = col('not full market'), vi = col('vat exclusive'), dsc = col('description of property')
  if (di < 0 || ai < 0 || pi < 0) return []
  const out: Sale[] = []
  for (const r of rows.slice(1)) {
    const date = toISODate(r[di])
    const raw = money(r[pi])
    if (!date || !raw) continue
    const vatExcl = /^yes/i.test(r[vi] || '')
    const newBuild = /new/i.test(r[dsc] || '') || vatExcl
    const address = String(r[ai] || '').trim().replace(/\s+/g, ' ')
    const county = String(r[ci] || '').trim()
    out.push({
      date, address, county,
      eircode: String(r[ei] || '').trim().toUpperCase(),
      area: areaOf(address, county),
      price: Math.round(vatExcl ? raw * (1 + VAT_NEW_HOMES) : raw),
      newBuild,
      notFull: /^yes/i.test(r[nf] || ''),
    })
  }
  return out
}

export function median(xs: number[]): number {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** Compact euro for map labels: €485k, €1.2m */
export function kEur(n: number): string {
  if (n >= 1e6) return '€' + (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'm'
  return '€' + Math.round(n / 1000) + 'k'
}
