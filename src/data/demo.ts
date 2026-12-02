/* Sample data shown only when the page runs outside Claude (local preview). */
import { isoMonth, pad, shiftMonth } from '../core/format'
import type { Tx } from '../core/types'

export function demoSeed(): Record<string, object> {
  const now = isoMonth()
  const seed: Record<string, object> = {}
  const spend: [string, string, number][] = [
    ['水电网', 'Electric Ireland', 96], ['食品杂货', 'Tesco', 62], ['食品杂货', 'Lidl', 41],
    ['食品杂货', 'Aldi', 38], ['外出就餐', 'Bunsen', 24], ['外出就餐', 'Ramen Co', 19], ['交通通勤', 'Irish Rail', 64],
    ['汽车/学车', 'Driving lesson', 40], ['订阅', 'Spotify', 11.99], ['购物', 'Penneys', 46], ['娱乐', 'Cinema', 14],
    ['给家里', 'Transfer home', 300], ['保险', 'VHI', 82],
  ]
  for (let k = 3; k >= 0; k--) {
    const m = shiftMonth(now, -k)
    const tx: Tx[] = []
    spend.forEach(([cat, note, amt], i) => {
      const day = Math.min(28, 1 + ((i * 7 + k * 3) % 27))
      const jitter = cat === '订阅' ? 1 : 0.8 + ((i * 13 + k * 7) % 5) / 10
      if (k === 0 && day > new Date().getDate()) return
      tx.push({ id: `d-${m}-${i}`, date: `${m}-${pad(day)}`, type: 'expense', cat, amount: Math.round(amt * jitter * 100) / 100, note, src: 'manual' })
    })
    if (k === 0) tx.push({ id: `d-${m}-u`, date: `${m}-01`, type: 'expense', cat: '未分类', amount: 23.4, note: 'CIRCLE K NAAS', src: 'csv' })
    seed[`months/${m}`] = { month: m, tx }
  }
  const nets = [70100, 72300, 73900, 75200, 77400, 79600]
  nets.forEach((n, i) => { const m = shiftMonth(now, i - 5); seed[`snapshots/${m}`] = { month: m, net: n } })
  Object.assign(seed, {
    'accounts/a1': { name: 'AIB 活期', kind: 'cash', balance: 3200, updated: `${now}-01` },
    'accounts/a2': { name: 'Revolut 储蓄', kind: 'saving', balance: 41000, updated: `${now}-01` },
    'accounts/a3': { name: '定期存款', kind: 'saving', balance: 30000, updated: `${now}-01` },
    'accounts/a4': { name: 'PRSA 养老金', kind: 'pension', balance: 4300, updated: `${now}-01` },
    'accounts/a5': { name: 'Trading 212', kind: 'invest', balance: 1500, updated: `${now}-01` },
    'accounts/a6': { name: '信用卡', kind: 'debt', balance: 400, updated: `${now}-01` },
    'goals/house': { name: '买房首付 + 费用', target: 50000, saved: 30000, deadline: '2029-11', note: '都柏林周边 3-bed semi' },
    'goals/car': { name: '买车（自动挡二手）', target: 5000, saved: 1200, deadline: shiftMonth(now, 6) },
    'goals/trip': { name: '2027 夏回长沙', target: 2500, saved: 600, deadline: '2027-08' },
    'holdings/h1': { ticker: 'VWCE', name: 'Vanguard FTSE All-World', shares: 10, cost: 118.2, price: 131.4, currency: 'EUR' },
    'holdings/h2': { ticker: 'AAPL', name: 'Apple', shares: 2, cost: 190, price: 228.5, currency: 'USD' },
    'budget/main': { income: 2950, cats: { '食品杂货': 400, '外出就餐': 150, '购物': 120, '交通通勤': 100 } },
    'rules/salary': { name: '工资', type: 'income', cat: '工资', amount: 2950, day: 25, start: shiftMonth(now, -3), active: true },
    'rules/rent': { name: '房租', type: 'expense', cat: '房租/房贷', amount: 1450, day: 1, start: shiftMonth(now, -3), active: true },
    ['reports/' + shiftMonth(now, -1)]: { month: shiftMonth(now, -1), body: '这是演示月报。在 Claude 里打开时，这里会显示每月 1 号自动生成的真实复盘。' },
  })
  return seed
}
