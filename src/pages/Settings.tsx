import { Code2, Copy, FileUp, Plus, Trash2, Users, User } from 'lucide-react'
import { useRef, useState } from 'react'
import { eur, num } from '../core/format'
import { applyMerchantRules, csvToTx, dedupe } from '../core/importing'
import { useBook } from '../data/BookProvider'
import { Button, Card, cx, Empty } from '../ui/kit'
import { useNav } from '../ui/nav'

export const REPO_URL = 'https://github.com/aa1092547508-hub/ledger-lens'

export default function Settings() {
  const { data, session, setBook, addTx, notify, deleteMerchant } = useBook()
  const nav = useNav()
  const file = useRef<HTMLInputElement>(null)
  const [copied, setCopied] = useState(false)

  const importCsv = async (f: File) => {
    const r = csvToTx(await f.text())
    if (r.error) return notify(r.error)
    const existing = Object.values(data.months).flat()
    const { fresh, dupes } = dedupe(applyMerchantRules(r.tx, data.merchants), existing)
    if (fresh.length) await addTx(fresh)
    notify(`导入 ${fresh.length} 笔，跳过 ${r.skipped + dupes.length} 笔（重复或未完成）`)
    nav.go('ledger')
  }

  const exportJson = async () => {
    const text = JSON.stringify({ exportedAt: new Date().toISOString(), ...data }, null, 2)
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { notify('浏览器不允许复制') }
  }

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <Card title="账本" className="md:col-span-2">
        <div className="grid gap-2 sm:grid-cols-2">
          {([['mine', User, '我的账本', '只有你自己能看到。把链接分享给朋友，他们打开后会得到各自独立的私人账本。'],
            ['shared', Users, '共享账本', '所有能打开这个链接、并有"可参与"权限的人都能看到和记账。适合家庭：建议单独开一个只分享给家人的副本。']] as const)
            .map(([id, Icon, title, desc]) => (
              <button key={id} type="button" aria-pressed={session.book === id} onClick={() => setBook(id)}
                className={cx('flex gap-3 rounded-[12px] border p-3 text-left transition', session.book === id ? 'border-ink bg-panel-2' : 'border-line hover:bg-panel-2')}>
                <Icon size={20} className="mt-0.5 shrink-0" />
                <span><b className="block font-semibold">{title}</b><span className="text-sm text-ink-2">{desc}</span></span>
              </button>
            ))}
        </div>
      </Card>

      <Card title="周期收支" action={<Button size="sm" variant="soft" onClick={() => nav.open({ kind: 'rule' })}><Plus size={16} />添加</Button>}>
        {data.rules.length ? data.rules.map(r => (
          <button key={r.id} type="button" onClick={() => nav.open({ kind: 'rule', item: r })} className="flex w-full items-center justify-between gap-3 border-b border-line py-2.5 text-left last:border-0 hover:opacity-80">
            <span><span className={cx('block text-[15px]', !r.active && 'text-ink-2 line-through')}>{r.name}</span><span className="text-xs text-ink-2">{r.cat} · 每月 {r.day} 号{r.end ? ` · 到 ${r.end}` : ''}</span></span>
            <span className={cx('num font-medium', r.type === 'income' && 'text-good')}>{r.type === 'income' ? '+' : '−'}{eur(num(r.amount), 2)}</span>
          </button>
        )) : <Empty>房租、工资、订阅这类固定收支设一次，每月到日自动入账。</Empty>}
      </Card>

      <Card title="预算" action={<Button size="sm" variant="soft" onClick={() => nav.open({ kind: 'budget' })}>编辑</Button>}>
        {Object.keys(data.budget.cats || {}).length ? (
          <ul className="text-[15px]">{Object.entries(data.budget.cats).map(([c, v]) => <li key={c} className="flex justify-between border-b border-line py-2 last:border-0"><span>{c}</span><span className="num">{eur(num(v))}/月</span></li>)}</ul>
        ) : <Empty>还没设预算。</Empty>}
      </Card>

      <Card title="导入银行流水">
        <p className="text-sm text-ink-2">支持 Revolut、AIB、BOI 等导出的 CSV。重复的交易会自动跳过，已有的商户规则会自动归类。</p>
        <input ref={file} type="file" accept=".csv,text/csv" hidden onChange={e => { const f = e.target.files?.[0]; if (f) void importCsv(f); e.target.value = '' }} />
        <Button variant="ghost" className="mt-3" onClick={() => file.current?.click()}><FileUp size={18} />选择 CSV 文件</Button>
      </Card>

      <Card title="商户自动归类">
        {data.merchants.length ? data.merchants.map(r => (
          <div key={r.id} className="flex items-center justify-between gap-2 border-b border-line py-2 text-[15px] last:border-0">
            <span className="min-w-0 truncate">含"{r.match}" → {r.cat}</span>
            <button type="button" aria-label={`删除规则 ${r.match}`} onClick={() => void deleteMerchant(r.id)} className="grid size-9 place-items-center rounded-full text-ink-2 hover:bg-panel-2"><Trash2 size={16} /></button>
          </div>
        )) : <Empty>在账单里给一笔交易改分类时，勾选"以后都这样归类"，规则就会出现在这里。</Empty>}
      </Card>

      <Card title="数据">
        <p className="text-sm text-ink-2">数据存在这个页面自带的数据库里。导出会把当前账本的全部数据复制为 JSON。</p>
        <Button variant="ghost" className="mt-3" onClick={() => void exportJson()}><Copy size={18} />{copied ? '已复制' : '复制全部数据 (JSON)'}</Button>
      </Card>

      <Card title="关于">
        <p className="text-sm text-ink-2">LedgerLens v0.2 · 开源（MIT）· React + Tailwind。{session.mode === 'demo' ? '当前是演示模式，数据不会保存。' : ''}</p>
        <a href={REPO_URL} target="_blank" rel="noreferrer" className="mt-3 inline-flex h-11 items-center gap-2 rounded-[10px] border border-hair px-4 text-[15px] font-medium hover:bg-panel-2"><Code2 size={18} />GitHub</a>
      </Card>
    </div>
  )
}
