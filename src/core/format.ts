export const pad = (n: number | string) => String(n).padStart(2, '0')

export const isoDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const isoMonth = (d = new Date()) => isoDate(d).slice(0, 7)

export function shiftMonth(m: string, k: number): string {
  let [y, mo] = m.split('-').map(Number)
  mo += k
  while (mo < 1) { mo += 12; y-- }
  while (mo > 12) { mo -= 12; y++ }
  return `${y}-${pad(mo)}`
}

/** Inclusive list of months from a to b. */
export function monthRange(a: string, b: string): string[] {
  const out: string[] = []
  for (let m = a; m <= b && out.length < 600; m = shiftMonth(m, 1)) out.push(m)
  return out
}

export function num(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0
  const n = parseFloat(String(v ?? '').replace(/[^0-9.\-]/g, ''))
  return Number.isFinite(n) ? n : 0
}

export const round2 = (n: number) => Math.round(n * 100) / 100

const fmtCache = new Map<string, Intl.NumberFormat>()
export function money(n: number, currency = 'EUR', digits = 0): string {
  const key = currency + digits
  let f = fmtCache.get(key)
  if (!f) {
    try {
      f = new Intl.NumberFormat('en-IE', { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits })
    } catch {
      f = new Intl.NumberFormat('en-IE', { minimumFractionDigits: digits, maximumFractionDigits: digits })
    }
    fmtCache.set(key, f)
  }
  return f.format(n || 0)
}
export const eur = (n: number, digits = 0) => money(n, 'EUR', digits)

/** Short axis label: €1.2k, €85k */
export function compactEur(n: number): string {
  const a = Math.abs(n)
  const s = a >= 1e6 ? (a / 1e6).toFixed(1) + 'm' : a >= 1e3 ? (a / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'k' : a.toFixed(0)
  return (n < 0 ? '−€' : '€') + s
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

export function monthLabel(m: string): string {
  const [y, mo] = m.split('-')
  return `${y}年${Number(mo)}月`
}
