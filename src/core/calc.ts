import { TRANSFER } from './categories'
import { isoMonth, num, shiftMonth } from './format'
import type { Account, Goal, Holding, Rule, Snapshot, Tx } from './types'

export const counts = (t: Tx) => t.cat !== TRANSFER

export interface MonthTotals { inc: number; exp: number; net: number; rate: number | null; byCat: Record<string, number>; count: number }

export function monthTotals(tx: Tx[] = []): MonthTotals {
  let inc = 0, exp = 0
  const byCat: Record<string, number> = {}
  for (const t of tx) {
    if (!counts(t)) continue
    const a = num(t.amount)
    if (t.type === 'income') inc += a
    else { exp += a; byCat[t.cat] = (byCat[t.cat] || 0) + a }
  }
  return { inc, exp, net: inc - exp, rate: inc > 0 ? (inc - exp) / inc : null, byCat, count: tx.length }
}

/** Top-n categories plus an "其他" bucket, largest first. */
export function topCategories(byCat: Record<string, number>, n = 5): { cat: string; value: number }[] {
  const sorted = Object.entries(byCat).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
  const top = sorted.slice(0, n).map(([cat, value]) => ({ cat, value }))
  const rest = sorted.slice(n).reduce((s, [, v]) => s + v, 0)
  if (rest > 0) top.push({ cat: '其他', value: rest })
  return top
}

export interface NetWorth { assets: number; debts: number; net: number; byKind: Record<string, number> }
export function netWorth(accounts: Account[]): NetWorth {
  let assets = 0, debts = 0
  const byKind: Record<string, number> = {}
  for (const a of accounts) {
    const b = num(a.balance)
    byKind[a.kind] = (byKind[a.kind] || 0) + b
    if (a.kind === 'debt') debts += b
    else assets += b
  }
  return { assets, debts, net: assets - debts, byKind }
}

/** Months from now until deadline (min 1), or null if no deadline. */
export function monthsLeft(deadline: string | undefined, now = isoMonth()): number | null {
  if (!deadline || !/^\d{4}-\d{2}$/.test(deadline)) return null
  const [y, m] = deadline.split('-').map(Number)
  const [ny, nm] = now.split('-').map(Number)
  return Math.max(1, (y - ny) * 12 + (m - nm))
}

export interface GoalStatus { target: number; saved: number; pct: number; left: number | null; perMonth: number | null; done: boolean }
export function goalStatus(g: Goal, now = isoMonth()): GoalStatus {
  const target = num(g.target), saved = num(g.saved)
  const left = monthsLeft(g.deadline, now)
  const remaining = Math.max(0, target - saved)
  return {
    target, saved,
    pct: target > 0 ? Math.min(1, saved / target) : 0,
    left,
    perMonth: target > 0 && left ? remaining / left : null,
    done: target > 0 && saved >= target,
  }
}

export interface HoldingRow { h: Holding; value: number; pl: number; plPct: number; currency: string }
export function holdingRows(hs: Holding[]): { rows: HoldingRow[]; totals: Record<string, { value: number; pl: number; cost: number }> } {
  const totals: Record<string, { value: number; pl: number; cost: number }> = {}
  const rows = hs.map(h => {
    const shares = num(h.shares), cost = num(h.cost), price = num(h.price) || cost
    const currency = h.currency || 'EUR'
    const value = shares * price, pl = shares * (price - cost)
    const t = (totals[currency] ||= { value: 0, pl: 0, cost: 0 })
    t.value += value; t.pl += pl; t.cost += shares * cost
    return { h, value, pl, plPct: cost ? price / cost - 1 : 0, currency }
  })
  return { rows, totals }
}

export function sortedSnaps(snaps: Snapshot[]): Snapshot[] {
  return [...snaps].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

export function lastMonths(n: number, end = isoMonth()): string[] {
  return Array.from({ length: n }, (_, i) => shiftMonth(end, i - n + 1))
}

/** Average monthly spend over the last n complete months that have data. */
export function avgSpend(months: Record<string, Tx[]>, n = 3, now = isoMonth()): number | null {
  const ms = lastMonths(n, shiftMonth(now, -1)).filter(m => (months[m] || []).length)
  if (!ms.length) return null
  return ms.reduce((s, m) => s + monthTotals(months[m]).exp, 0) / ms.length
}

export const describeRule = (r: Rule) => `每月 ${r.day} 号`
