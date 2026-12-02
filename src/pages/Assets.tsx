import { Plus } from 'lucide-react'
import { holdingRows, netWorth } from '../core/calc'
import { KIND_LABEL, KIND_ORDER } from '../core/categories'
import { eur, money, num } from '../core/format'
import { useBook } from '../data/BookProvider'
import { Bar, Button, Card, cx, Empty } from '../ui/kit'
import { useNav } from '../ui/nav'

export default function Assets() {
  const { data } = useBook()
  const nav = useNav()
  const nw = netWorth(data.accounts)
  const { rows, totals } = holdingRows(data.holdings)
  const grouped = KIND_ORDER.map(k => [k, data.accounts.filter(a => a.kind === k)] as const).filter(([, a]) => a.length)

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
      <Card className="md:col-span-5">
        <div className="text-sm text-ink-2">净资产</div>
        <div className="font-display text-[clamp(36px,8vw,52px)] font-semibold leading-none tracking-tight">{eur(nw.net)}</div>
        <div className="mt-4 grid gap-3">
          {KIND_ORDER.filter(k => nw.byKind[k]).map(k => (
            <div key={k}>
              <div className="flex justify-between text-[15px]"><span>{KIND_LABEL[k]}</span>
                <span className="num font-medium">{k === 'debt' ? '−' : ''}{eur(nw.byKind[k])} <span className="font-normal text-ink-2">{k !== 'debt' && nw.assets ? Math.round((nw.byKind[k] / nw.assets) * 100) + '%' : ''}</span></span>
              </div>
              <Bar value={nw.byKind[k]} max={nw.assets || 1} over={k === 'debt'} className="mt-1.5" />
            </div>
          ))}
          {!data.accounts.length && <Empty>添加你的活期、储蓄、养老金、投资账户和贷款，就能算出净资产。</Empty>}
        </div>
      </Card>

      <Card title="账户" className="md:col-span-7" action={<Button size="sm" variant="soft" onClick={() => nav.open({ kind: 'account' })}><Plus size={16} />添加</Button>}>
        {grouped.map(([k, accs]) => (
          <div key={k} className="mb-2">
            <div className="pt-1 pb-1 text-xs text-ink-2">{KIND_LABEL[k]}</div>
            {accs.map(a => (
              <button key={a.id} type="button" onClick={() => nav.open({ kind: 'account', item: a })} className="flex w-full items-center justify-between gap-3 border-b border-line py-2.5 text-left last:border-0 hover:opacity-80">
                <span className="min-w-0"><span className="block text-[15px]">{a.name}</span><span className="block truncate text-xs text-ink-2">{a.updated ? `更新于 ${a.updated}` : ''}{a.note ? ` · ${a.note}` : ''}</span></span>
                <span className={cx('num shrink-0 text-[15px] font-medium', a.kind === 'debt' && 'text-red')}>{a.kind === 'debt' ? '−' : ''}{eur(num(a.balance))}</span>
              </button>
            ))}
          </div>
        ))}
        <p className="mt-2 text-xs text-ink-2">每月更新一次余额就够了，保存时会自动记下当月净资产。负债（贷款、信用卡）填正数。</p>
      </Card>

      <Card title="投资持仓" className="md:col-span-12" action={<Button size="sm" variant="soft" onClick={() => nav.open({ kind: 'holding' })}><Plus size={16} />添加</Button>}>
        {rows.length > 0 && (
          <ul className="sm:hidden">
            {rows.map(r => (
              <li key={r.h.id}>
                <button type="button" onClick={() => nav.open({ kind: 'holding', item: r.h })} className="flex w-full items-center justify-between gap-3 border-b border-line py-2.5 text-left hover:opacity-80">
                  <span className="min-w-0"><b className="block font-semibold">{r.h.ticker}</b><span className="num block truncate text-xs text-ink-2">{num(r.h.shares)} 股 · 成本 {money(num(r.h.cost), r.currency, 2)} · 现价 {money(num(r.h.price), r.currency, 2)}</span></span>
                  <span className="num shrink-0 text-right"><span className="block font-medium">{money(r.value, r.currency)}</span><span className={cx('block text-xs', r.pl < 0 ? 'text-red' : 'text-good')}>{r.pl < 0 ? '−' : '+'}{money(Math.abs(r.pl), r.currency)} · {(r.plPct * 100).toFixed(1)}%</span></span>
                </button>
              </li>
            ))}
            {Object.entries(totals).map(([c, t]) => (
              <li key={c} className="num flex justify-between py-2.5 font-semibold"><span>合计 {c}</span><span>{money(t.value, c)} <span className={t.pl < 0 ? 'text-red' : 'text-good'}>{t.pl < 0 ? '−' : '+'}{money(Math.abs(t.pl), c)}</span></span></li>
            ))}
          </ul>
        )}
        {rows.length ? (
          <div className="-mx-1 hidden overflow-x-auto px-1 sm:block">
            <table className="num w-full min-w-[520px] text-sm">
              <thead className="text-ink-2"><tr>{['代码', '股数', '成本', '现价', '市值', '盈亏'].map((h, i) => <th key={h} className={cx('py-2 font-normal', i ? 'text-right' : 'text-left')}>{h}</th>)}</tr></thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.h.id} onClick={() => nav.open({ kind: 'holding', item: r.h })} className="cursor-pointer border-t border-line hover:bg-panel-2">
                    <td className="py-2.5"><b className="font-semibold">{r.h.ticker}</b><span className="block max-w-[14ch] truncate text-xs text-ink-2">{r.h.name}</span></td>
                    <td className="text-right">{num(r.h.shares)}</td>
                    <td className="text-right">{money(num(r.h.cost), r.currency, 2)}</td>
                    <td className="text-right">{money(num(r.h.price), r.currency, 2)}</td>
                    <td className="text-right font-medium">{money(r.value, r.currency)}</td>
                    <td className={cx('text-right', r.pl < 0 ? 'text-red' : 'text-good')}>{r.pl < 0 ? '−' : '+'}{money(Math.abs(r.pl), r.currency)}<span className="block text-xs">{(r.plPct * 100).toFixed(1)}%</span></td>
                  </tr>
                ))}
                {Object.entries(totals).map(([c, t]) => (
                  <tr key={c} className="border-t border-hair font-semibold"><td className="py-2.5">合计 {c}</td><td /><td /><td /><td className="text-right">{money(t.value, c)}</td><td className={cx('text-right', t.pl < 0 ? 'text-red' : 'text-good')}>{t.pl < 0 ? '−' : '+'}{money(Math.abs(t.pl), c)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty>记录股票/ETF 的股数、成本和现价，看盈亏。</Empty>}
        <p className="mt-2 text-xs text-ink-2">现价需要手动更新。券商账户的欧元总额也请在上面"账户"里记一笔，用于计算净资产。</p>
      </Card>
    </div>
  )
}
