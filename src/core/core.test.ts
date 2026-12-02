import { describe, expect, it } from 'vitest'
import { goalStatus, monthTotals, netWorth, topCategories, holdingRows } from './calc'
import { applyMerchantRules, csvToTx, dedupe, duePostings, merchantKey, toISODate } from './importing'
import { shiftMonth, monthRange } from './format'
import type { Tx, Rule } from './types'

const tx = (o: Partial<Tx>): Tx => ({ id: Math.random().toString(), date: '2026-11-03', type: 'expense', cat: '食品杂货', amount: 10, ...o })

describe('months', () => {
  it('shifts across years', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(monthRange('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02'])
  })
})

describe('monthTotals', () => {
  it('excludes transfers and computes savings rate', () => {
    const t = monthTotals([tx({ type: 'income', cat: '工资', amount: 3000 }), tx({ amount: 1000 }), tx({ cat: '转账', amount: 500 })])
    expect(t.inc).toBe(3000)
    expect(t.exp).toBe(1000)
    expect(t.rate).toBeCloseTo(2 / 3)
    expect(t.byCat).toEqual({ 食品杂货: 1000 })
  })
  it('groups the tail into 其他', () => {
    const top = topCategories({ a: 5, b: 4, c: 3, d: 2 }, 2)
    expect(top).toEqual([{ cat: 'a', value: 5 }, { cat: 'b', value: 4 }, { cat: '其他', value: 5 }])
  })
})

describe('netWorth & goals & holdings', () => {
  it('subtracts debts', () => {
    const n = netWorth([{ id: '1', name: 'a', kind: 'saving', balance: 1000 }, { id: '2', name: 'b', kind: 'debt', balance: 300 }])
    expect(n.net).toBe(700)
  })
  it('computes monthly need', () => {
    const s = goalStatus({ id: 'g', name: 'car', target: 5000, saved: 1000, deadline: '2027-06' }, '2026-12')
    expect(s.left).toBe(6)
    expect(s.perMonth).toBeCloseTo(4000 / 6)
  })
  it('totals holdings per currency', () => {
    const { totals } = holdingRows([{ id: 'h', ticker: 'X', shares: 10, cost: 100, price: 120, currency: 'USD' }])
    expect(totals.USD.pl).toBe(200)
  })
})

describe('CSV import', () => {
  it('reads Revolut format and skips pending', () => {
    const csv = 'Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance\n' +
      'CARD_PAYMENT,Current,2026-11-02 10:00:00,2026-11-03 09:00:00,Tesco,-12.50,0.00,EUR,COMPLETED,100\n' +
      'CARD_PAYMENT,Current,2026-11-04 10:00:00,,Lidl,-5.00,0.00,EUR,PENDING,95\n' +
      'TOPUP,Current,2026-11-05 10:00:00,2026-11-05 10:00:00,"Top-up by *1234",200.00,0.00,EUR,COMPLETED,295\n'
    const r = csvToTx(csv)
    expect(r.tx).toHaveLength(2)
    expect(r.skipped).toBe(1)
    expect(r.tx[0]).toMatchObject({ date: '2026-11-03', type: 'expense', amount: 12.5, note: 'Tesco' })
    expect(r.tx[1].type).toBe('income')
  })
  it('reads AIB debit/credit columns with Irish dates', () => {
    const csv = 'Posted Account,Posted Transactions Date,Description1,Debit Amount,Credit Amount\n123,05/11/2026,SPAR NAAS,7.20,\n123,25/11/2026,SALARY,,2950.00\n'
    const r = csvToTx(csv)
    expect(r.tx.map(t => [t.date, t.type, t.amount])).toEqual([['2026-11-05', 'expense', 7.2], ['2026-11-25', 'income', 2950]])
  })
  it('parses dates', () => {
    expect(toISODate('3/1/26')).toBe('2026-01-03')
  })
})

describe('dedupe & rules', () => {
  it('drops duplicates once each', () => {
    const existing = [tx({ amount: 10 })]
    const { fresh, dupes } = dedupe([tx({ amount: 10 }), tx({ amount: 10 }), tx({ amount: 11 })], existing)
    expect(dupes).toHaveLength(1)
    expect(fresh).toHaveLength(2)
  })
  it('applies merchant rules to uncategorised only', () => {
    const out = applyMerchantRules([tx({ cat: '未分类', note: 'TESCO STORES 3021' }), tx({ cat: '购物', note: 'tesco' })], [{ id: 'm', match: 'tesco', cat: '食品杂货' }])
    expect(out.map(t => t.cat)).toEqual(['食品杂货', '购物'])
    expect(merchantKey('TESCO STORES 3021 DUBLIN')).toBe('tesco stores')
  })
  it('posts recurring rules idempotently', () => {
    const rule: Rule = { id: 'rent', name: '房租', type: 'expense', cat: '房租/房贷', amount: 1500, day: 1, start: '2026-10', active: true }
    const due = duePostings([rule], {}, '2026-12-02')
    expect(due.map(t => t.date)).toEqual(['2026-10-01', '2026-11-01', '2026-12-01'])
    const again = duePostings([rule], { '2026-10': [due[0]], '2026-11': [due[1]], '2026-12': [due[2]] }, '2026-12-02')
    expect(again).toHaveLength(0)
    const salary = { ...rule, id: 's', day: 25 }
    expect(duePostings([salary], {}, '2026-12-02').map(t => t.date)).toEqual(['2026-10-25', '2026-11-25'])
  })
})
