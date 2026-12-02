import { AnimatePresence, motion } from 'motion/react'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { monthTotals } from '../core/calc'
import { TRANSFER, UNCATEGORISED } from '../core/categories'
import { eur, isoMonth, monthLabel, num, shiftMonth } from '../core/format'
import { useBook } from '../data/BookProvider'
import { CatIcon, cx, Empty } from '../ui/kit'
import { useNav } from '../ui/nav'

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export default function Ledger() {
  const { data } = useBook()
  const nav = useNav()
  const m = nav.ledgerMonth
  const [q, setQ] = useState('')
  const all = data.months[m] || []
  const t = monthTotals(all)
  const cats = useMemo(() => {
    const s = new Map<string, number>()
    for (const x of all) s.set(x.cat, (s.get(x.cat) || 0) + 1)
    return [...s.entries()].sort((a, b) => (a[0] === UNCATEGORISED ? -1 : b[0] === UNCATEGORISED ? 1 : b[1] - a[1])).map(([c]) => c)
  }, [all])
  const cat = nav.ledgerCat
  const list = all
    .filter(x => !cat || x.cat === cat)
    .filter(x => !q || `${x.note || ''} ${x.cat} ${x.amount}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
  const days = useMemo(() => {
    const g = new Map<string, typeof list>()
    for (const x of list) g.set(x.date, [...(g.get(x.date) || []), x])
    return [...g.entries()]
  }, [list])

  return (
    <div className="grid gap-3">
      <section className="card">
        <div className="flex items-center justify-between gap-2">
          <button type="button" aria-label="上个月" onClick={() => nav.setLedgerMonth(shiftMonth(m, -1))} className="grid size-11 place-items-center rounded-full hover:bg-panel-2"><ChevronLeft /></button>
          <div className="text-center">
            <div className="font-display text-xl font-semibold">{monthLabel(m)}</div>
            <div className="num text-sm text-ink-2">收入 {eur(t.inc)} · 支出 {eur(t.exp)}</div>
          </div>
          <button type="button" aria-label="下个月" disabled={m >= isoMonth()} onClick={() => nav.setLedgerMonth(shiftMonth(m, 1))} className="grid size-11 place-items-center rounded-full hover:bg-panel-2 disabled:opacity-30"><ChevronRight /></button>
        </div>
        <div className="relative mt-3">
          <Search size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-2" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="搜索商户、备注、金额" aria-label="搜索" className="field pl-10" />
        </div>
        <div className="-mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {['', ...cats].map(c => (
            <button key={c || 'all'} type="button" aria-pressed={cat === c} onClick={() => nav.setLedgerCat(c)}
              className={cx('h-9 shrink-0 rounded-full px-3.5 text-sm transition', cat === c ? 'bg-ink text-panel' : 'bg-panel-2 text-ink', c === UNCATEGORISED && cat !== c && 'text-red')}>
              {c || '全部'}{c === UNCATEGORISED ? ` ${all.filter(x => x.cat === c).length}` : ''}
            </button>
          ))}
        </div>
      </section>

      <section className="card py-2">
        {days.length ? days.map(([d, items]) => {
          const out = items.filter(x => x.type === 'expense' && x.cat !== TRANSFER).reduce((s, x) => s + num(x.amount), 0)
          return (
            <div key={d}>
              <div className="sticky top-14 z-10 -mx-[18px] flex justify-between bg-panel/95 px-[18px] pt-3 pb-1 text-xs text-ink-2 backdrop-blur md:top-0">
                <span>{Number(d.slice(5, 7))}月{Number(d.slice(8))}日 {WEEK[new Date(d + 'T12:00').getDay()]}</span>
                {out > 0 && <span className="num">支出 {eur(out, 2)}</span>}
              </div>
              <AnimatePresence initial={false}>
                {items.map(x => (
                  <motion.button layout key={x.id} type="button" onClick={() => nav.open({ kind: 'tx', tx: x })}
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0 }}
                    className="flex w-full items-center gap-3 rounded-lg py-2 text-left hover:bg-panel-2">
                    <CatIcon cat={x.cat} />
                    <span className="min-w-0 flex-1">
                      <span className={cx('block text-[15px]', x.cat === UNCATEGORISED && 'text-red')}>{x.note || x.cat}</span>
                      <span className="block truncate text-xs text-ink-2">{x.cat}{x.src === 'recurring' ? ' · 周期' : x.src === 'ai' ? ' · AI 识别' : x.src === 'csv' ? ' · 导入' : ''}</span>
                    </span>
                    <span className={cx('num shrink-0 text-[15px] font-medium', x.type === 'income' && 'text-good', x.cat === TRANSFER && 'text-ink-2')}>
                      {x.type === 'income' ? '+' : '−'}{eur(num(x.amount), 2)}
                    </span>
                  </motion.button>
                ))}
              </AnimatePresence>
            </div>
          )
        }) : <Empty>{all.length ? '没有符合条件的记录' : '这个月还没有记录。点 + 记一笔，或在设置里导入银行 CSV。'}</Empty>}
      </section>
    </div>
  )
}
