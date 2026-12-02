import { UNCATEGORISED } from './categories'
import { isoDate, monthRange, num, pad, round2, uid } from './format'
import type { MerchantRule, Rule, Tx } from './types'

/* ---------------- CSV ---------------- */

export function parseCSV(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], f = '', q = false
  text = text.replace(/^﻿/, '')
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++ } else q = false } else f += c
    } else if (c === '"') q = true
    else if (c === ',') { row.push(f); f = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(f); rows.push(row); row = []; f = ''
    } else f += c
  }
  if (f || row.length) { row.push(f); rows.push(row) }
  return rows.filter(r => r.some(x => x.trim()))
}

/** Accepts YYYY-MM-DD[ time] or DD/MM/YYYY (Irish banks). */
export function toISODate(s: string): string | null {
  s = String(s || '').trim()
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`
  m = s.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})/)
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${pad(m[2])}-${pad(m[1])}` }
  return null
}

export interface CsvResult { tx: Tx[]; skipped: number; error?: string }

export function csvToTx(text: string): CsvResult {
  const rows = parseCSV(text)
  if (rows.length < 2) return { tx: [], skipped: 0, error: '文件里没有可读的数据' }
  const h = rows[0].map(x => x.trim().toLowerCase())
  const find = (...ks: string[]) => {
    for (const k of ks) { const i = h.indexOf(k); if (i >= 0) return i }
    for (const k of ks) { const i = h.findIndex(x => x.includes(k)); if (i >= 0) return i }
    return -1
  }
  const di = find('completed date', 'posted transactions date', 'transaction date', 'date')
  const ai = h.indexOf('amount')
  const dbi = find('debit amount', 'debit'), ci = find('credit amount', 'credit')
  const ni = find('description', 'description1', 'details', 'narrative', 'merchant')
  const si = h.indexOf('state'), fi = h.indexOf('fee')
  if (di < 0 || (ai < 0 && dbi < 0 && ci < 0)) return { tx: [], skipped: 0, error: '认不出日期或金额列' }
  const tx: Tx[] = []
  let skipped = 0
  for (const r of rows.slice(1)) {
    if (si >= 0 && r[si] && !/complet/i.test(r[si])) { skipped++; continue }
    const date = toISODate(r[di])
    if (!date) { skipped++; continue }
    let amt = ai >= 0 ? num(r[ai]) : num(r[ci]) - num(r[dbi])
    if (fi >= 0) amt -= num(r[fi])
    if (!amt) { skipped++; continue }
    tx.push({ id: uid(), date, type: amt > 0 ? 'income' : 'expense', cat: UNCATEGORISED, amount: round2(Math.abs(amt)), note: String(r[ni] ?? '').trim().slice(0, 120), src: 'csv' })
  }
  return { tx, skipped }
}

/* ---------------- dedupe & merchant rules ---------------- */

export const txKey = (t: Pick<Tx, 'date' | 'amount' | 'type'>) => `${t.date}|${round2(num(t.amount))}|${t.type}`

/** Drops candidates that match an existing transaction on date + amount + type. */
export function dedupe(candidates: Tx[], existing: Tx[]): { fresh: Tx[]; dupes: Tx[] } {
  const seen = new Map<string, number>()
  for (const t of existing) seen.set(txKey(t), (seen.get(txKey(t)) || 0) + 1)
  const fresh: Tx[] = [], dupes: Tx[] = []
  for (const t of candidates) {
    const k = txKey(t), c = seen.get(k) || 0
    if (c > 0) { dupes.push(t); seen.set(k, c - 1) } else fresh.push(t)
  }
  return { fresh, dupes }
}

export function applyMerchantRules(tx: Tx[], rules: MerchantRule[]): Tx[] {
  if (!rules.length) return tx
  return tx.map(t => {
    if (t.cat !== UNCATEGORISED || !t.note) return t
    const note = t.note.toLowerCase()
    const r = rules.find(r => r.match && note.includes(r.match.toLowerCase()))
    return r ? { ...t, cat: r.cat } : t
  })
}

/** A short, stable merchant key from a bank description: "TESCO STORES 3021 DUBLIN" → "tesco stores" */
export function merchantKey(note: string): string {
  return note.toLowerCase().replace(/[*#].*$/, '').replace(/\d+/g, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 2).join(' ')
}

/* ---------------- recurring rules ---------------- */

/**
 * Transactions that recurring rules should have posted by `today` and that do not exist yet.
 * Ids are deterministic (r-<ruleId>-<YYYY-MM>) so posting is idempotent.
 */
export function duePostings(rules: Rule[], months: Record<string, Tx[]>, today = isoDate()): Tx[] {
  const out: Tx[] = []
  const thisMonth = today.slice(0, 7), day = Number(today.slice(8, 10))
  for (const r of rules) {
    if (!r.active || !r.start || !(num(r.amount) > 0)) continue
    const last = r.end && r.end < thisMonth ? r.end : thisMonth
    for (const m of monthRange(r.start, last)) {
      const d = Math.min(Math.max(1, Math.round(r.day || 1)), 28)
      if (m === thisMonth && d > day) continue
      const id = `r-${r.id}-${m}`
      if ((months[m] || []).some(t => t.id === id)) continue
      out.push({ id, date: `${m}-${pad(d)}`, type: r.type, cat: r.cat, amount: round2(num(r.amount)), note: r.name, src: 'recurring' })
    }
  }
  return out
}

/** Group transactions by YYYY-MM. */
export function byMonth(tx: Tx[]): Record<string, Tx[]> {
  const out: Record<string, Tx[]> = {}
  for (const t of tx) (out[t.date.slice(0, 7)] ||= []).push(t)
  return out
}
