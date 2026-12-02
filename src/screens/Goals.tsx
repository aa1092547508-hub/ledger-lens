import { motion } from 'motion/react'
import { Plus } from 'lucide-react'
import { avgSpend, goalStatus, monthTotals, lastMonths } from '../core/calc'
import { eur, shiftMonth, isoMonth } from '../core/format'
import { useBook } from '../data/BookProvider'
import { Button, Card, Empty, Ring } from '../ui/kit'
import { useNav } from '../ui/nav'

export default function Goals() {
  const { data } = useBook()
  const nav = useNav()
  const goals = [...data.goals].sort((a, b) => ((a.deadline || '9999') < (b.deadline || '9999') ? -1 : 1))
  const need = goals.reduce((s, g) => { const st = goalStatus(g); return s + (st.done ? 0 : st.perMonth || 0) }, 0)
  const months = lastMonths(3, shiftMonth(isoMonth(), -1)).filter(m => (data.months[m] || []).length)
  const avgNet = months.length ? months.reduce((s, m) => s + monthTotals(data.months[m]).net, 0) / months.length : null
  const spend = avgSpend(data.months)

  return (
    <div className="grid gap-3">
      <Card>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <div><div className="text-sm text-ink-2">所有目标每月需存</div><div className="font-display text-[28px] font-semibold">{eur(need)}</div></div>
          <div><div className="text-sm text-ink-2">近 3 个月平均结余</div><div className="font-display text-[28px] font-semibold">{avgNet == null ? '—' : eur(avgNet)}</div></div>
          <div className="col-span-2 sm:col-span-1"><div className="text-sm text-ink-2">判断</div>
            <div className="mt-1 text-[15px]">{avgNet == null ? '记满一个月后给出判断' : avgNet >= need ? <span className="text-good">按现在的结余能跟上所有目标</span> : <span className="text-red">每月还差 {eur(need - avgNet)}，需要调整目标或开支</span>}</div>
          </div>
        </div>
        {spend != null && <p className="mt-3 text-xs text-ink-2">参考：近几个月平均每月支出 {eur(spend)}。应急金一般建议覆盖 3–6 个月支出。</p>}
      </Card>

      <div className="grid gap-3 md:grid-cols-2">
        {goals.map((g, i) => {
          const s = goalStatus(g)
          return (
            <motion.section key={g.id} className="card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
              <div className="flex items-start gap-4">
                <div className="relative">
                  <Ring pct={s.pct} size={64} />
                  <span className="num absolute inset-0 grid place-items-center text-sm font-semibold">{s.target ? Math.round(s.pct * 100) + '%' : '—'}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-[17px] font-semibold">{g.name}</h3>
                  <div className="num text-[15px]">{s.target ? <>{eur(s.saved)} <span className="text-ink-2">/ {eur(s.target)}</span></> : <span className="text-ink-2">还没设目标金额</span>}</div>
                  <div className="mt-1 text-xs text-ink-2">{[g.deadline && `${g.deadline} 前`, s.left && `还剩 ${s.left} 个月`, g.note].filter(Boolean).join(' · ')}</div>
                </div>
              </div>
              {s.perMonth != null && !s.done && <div className="mt-3 rounded-[10px] bg-panel-2 px-3 py-2 text-sm">每月需存 <b className="num font-semibold">{eur(s.perMonth)}</b></div>}
              {s.done && <div className="mt-3 rounded-[10px] bg-panel-2 px-3 py-2 text-sm text-good">已达成</div>}
              <div className="mt-3 flex gap-2">
                <Button size="sm" onClick={() => nav.open({ kind: 'deposit', item: g })}>存入</Button>
                <Button size="sm" variant="ghost" onClick={() => nav.open({ kind: 'goal', item: g })}>编辑</Button>
              </div>
            </motion.section>
          )
        })}
      </div>
      {!goals.length && <Card><Empty>还没有目标。买房、买车、旅行、应急金，都可以设成目标。</Empty></Card>}
      <div><Button variant="soft" onClick={() => nav.open({ kind: 'goal' })}><Plus size={16} />添加目标</Button></div>
    </div>
  )
}
