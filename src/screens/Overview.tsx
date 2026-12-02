import { motion } from 'motion/react'
import { ChevronRight, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { goalStatus, lastMonths, monthTotals, netWorth, sortedSnaps, topCategories } from '../core/calc'
import { UNCATEGORISED } from '../core/categories'
import { eur, isoMonth, monthLabel, num, shiftMonth } from '../core/format'
import { useBook } from '../data/BookProvider'
import { CashflowBars, Donut, NetWorthArea, slotFor } from '../ui/charts'
import { Bar, Button, Card, Delta, Empty } from '../ui/kit'
import { useNav } from '../ui/nav'

const rise = { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 } }

export default function Overview() {
  const { data, session } = useBook()
  const nav = useNav()
  const m = isoMonth()
  const nw = netWorth(data.accounts)
  const snaps = sortedSnaps(data.snaps)
  const prev = snaps.filter(s => s.id < m).pop()
  const t = monthTotals(data.months[m])
  const last = monthTotals(data.months[shiftMonth(m, -1)])
  const slices = topCategories(t.byCat, 5)
  const uncats = (data.months[m] || []).filter(x => x.cat === UNCATEGORISED).length + (data.months[shiftMonth(m, -1)] || []).filter(x => x.cat === UNCATEGORISED).length
  const flow = useMemo(() => lastMonths(6).map(mm => { const x = monthTotals(data.months[mm]); return { m: mm, inc: Math.round(x.inc), exp: Math.round(x.exp) } }), [data.months])
  const [table, setTable] = useState(false)
  const budgets = Object.entries(data.budget.cats || {}).filter(([, v]) => num(v) > 0)
  const report = [...data.reports].sort((a, b) => (a.id < b.id ? -1 : 1)).pop()
  const points = snaps.map(s => ({ m: s.id, v: num(s.net) }))

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
      <motion.section {...rise} className="card md:col-span-7">
        <div className="text-sm text-ink-2">净资产</div>
        <div className="font-display text-[clamp(40px,9vw,60px)] font-semibold leading-none tracking-tight">{eur(nw.net)}</div>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {prev ? <span>较 {monthLabel(prev.id)} <Delta value={nw.net - num(prev.net)} fmt={eur} /></span> : <span className="text-ink-2">{data.accounts.length ? '下个月更新余额后显示变化' : '先在"资产"里添加账户余额'}</span>}
          <span className="text-ink-2">资产 {eur(nw.assets)} · 负债 {eur(nw.debts)}</span>
        </div>
        <div className="mt-3"><NetWorthArea points={points} /></div>
      </motion.section>

      <motion.section {...rise} transition={{ delay: 0.05 }} className="grid grid-cols-2 gap-3 md:col-span-5">
        {[
          ['本月收入', eur(t.inc), null],
          ['本月支出', eur(t.exp), last.exp ? <span key="d" className="text-ink-2">上月 {eur(last.exp)}</span> : null],
          ['本月结余', eur(t.net), null],
          ['储蓄率', t.rate == null ? '—' : Math.round(t.rate * 100) + '%', null],
        ].map(([k, v, d], i) => (
          <div key={i} className="card flex flex-col justify-between">
            <div className="text-sm text-ink-2">{k}</div>
            <div className="mt-2 font-display text-[26px] font-semibold leading-tight">{v}</div>
            {d && <div className="mt-1 text-xs">{d}</div>}
          </div>
        ))}
      </motion.section>

      {uncats > 0 && (
        <button type="button" onClick={() => nav.go('ledger', { cat: UNCATEGORISED })}
          className="card flex items-center gap-3 text-left md:col-span-12 hover:bg-panel-2">
          <span className="grid size-9 place-items-center rounded-full bg-red/12 text-red"><Sparkles size={18} /></span>
          <span className="flex-1"><b className="font-semibold">{uncats} 笔交易待归类</b><span className="block text-sm text-ink-2">点一下归类；改过一次的商户以后会自动归类</span></span>
          <ChevronRight size={18} className="text-ink-2" />
        </button>
      )}

      <Card title="本月花在哪" className="md:col-span-6">
        {slices.length ? (
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
            <Donut slices={slices} total={t.exp} onPick={c => c !== '其他' && nav.go('ledger', { cat: c, month: m })} />
            <ul className="w-full flex-1">
              {slices.map((s, i) => (
                <li key={s.cat}>
                  <button type="button" disabled={s.cat === '其他'} onClick={() => nav.go('ledger', { cat: s.cat, month: m })}
                    className="flex w-full items-center gap-2.5 border-b border-line py-2 text-left last:border-0 enabled:hover:opacity-80">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: slotFor(i, s.cat) }} />
                    <span className="flex-1 text-[15px]">{s.cat}</span>
                    <span className="num text-sm text-ink-2">{Math.round((s.value / t.exp) * 100)}%</span>
                    <span className="num w-20 text-right text-[15px] font-medium">{eur(s.value)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : <Empty>这个月还没有支出记录。点右下角的 + 拍张小票试试。</Empty>}
      </Card>

      <Card title="近 6 个月收支" className="md:col-span-6"
        action={<button type="button" onClick={() => setTable(v => !v)} className="text-sm text-ink-2 underline-offset-2 hover:underline">{table ? '看图' : '看表格'}</button>}>
        <div className="mb-1 flex gap-4 text-sm text-ink-2">
          <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-[var(--s1)]" />收入</span>
          <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-[var(--s2)]" />支出</span>
        </div>
        {table ? (
          <table className="num w-full text-sm">
            <thead className="text-ink-2"><tr><th className="py-1.5 text-left font-normal">月份</th><th className="text-right font-normal">收入</th><th className="text-right font-normal">支出</th><th className="text-right font-normal">结余</th></tr></thead>
            <tbody>{[...flow].reverse().map(r => <tr key={r.m} className="border-t border-line"><td className="py-1.5">{r.m}</td><td className="text-right">{eur(r.inc)}</td><td className="text-right">{eur(r.exp)}</td><td className={r.inc - r.exp < 0 ? 'text-right text-red' : 'text-right'}>{eur(r.inc - r.exp)}</td></tr>)}</tbody>
          </table>
        ) : flow.some(r => r.inc || r.exp) ? <CashflowBars rows={flow} /> : <Empty>记账满一个月后，这里会出现收入和支出的对比。</Empty>}
      </Card>

      <Card title="储蓄目标" className="md:col-span-6" action={<button type="button" className="text-sm text-ink-2 hover:underline" onClick={() => nav.go('goals')}>全部</button>}>
        {data.goals.length ? data.goals.map(g => {
          const s = goalStatus(g)
          return (
            <div key={g.id} className="border-b border-line py-2.5 last:border-0">
              <div className="flex justify-between gap-3 text-[15px]"><span>{g.name}</span><span className="num font-medium">{s.target ? `${eur(s.saved)} / ${eur(s.target)}` : <span className="text-ink-2">未设金额</span>}</span></div>
              <Bar value={s.saved} max={s.target} className="mt-2" />
              <div className="mt-1 text-xs text-ink-2">{[g.deadline && `${g.deadline} 前`, s.perMonth != null && (s.done ? '已达成' : `每月需存 ${eur(s.perMonth)}`)].filter(Boolean).join(' · ')}</div>
            </div>
          )
        }) : <Empty>还没有目标。</Empty>}
      </Card>

      <Card title="本月预算" className="md:col-span-6" action={<button type="button" className="text-sm text-ink-2 hover:underline" onClick={() => nav.open({ kind: 'budget' })}>设置</button>}>
        {budgets.length ? budgets.map(([c, b]) => {
          const v = t.byCat[c] || 0, over = v > num(b)
          return (
            <div key={c} className="border-b border-line py-2.5 last:border-0">
              <div className="flex justify-between text-[15px]"><span>{c}</span><span className={over ? 'num font-medium text-red' : 'num font-medium'}>{eur(v)} <span className="font-normal text-ink-2">/ {eur(num(b))}</span></span></div>
              <Bar value={v} max={num(b)} over={over} className="mt-2" />
            </div>
          )
        }) : <div className="flex items-center justify-between gap-3"><Empty>给主要支出设个月预算，超了会变红。</Empty><Button size="sm" variant="soft" onClick={() => nav.open({ kind: 'budget' })}>设置预算</Button></div>}
      </Card>

      {(report || session.mode !== 'http') && <Card title={report ? `Claude 月报 · ${monthLabel(report.month || report.id)}` : 'Claude 月报'} className="md:col-span-12">
        {report ? <p className="max-w-[70ch] whitespace-pre-wrap text-[15px] leading-relaxed">{String(report.body || '')}</p>
          : <Empty>每月 1 号，Claude 会读取这里的数据，帮你归类、写复盘月报，显示在这里。</Empty>}
      </Card>}
    </div>
  )
}
