import { Code2, Copy, FileUp, LogOut, Plus, Trash2, Users, User, UserMinus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { eur, num } from '../core/format'
import { applyMerchantRules, csvToTx, dedupe } from '../core/importing'
import { useBook, type Member } from '../data/BookProvider'
import { Button, Card, cx, Empty } from '../ui/kit'
import { useNav } from '../ui/nav'

export const REPO_URL = 'https://github.com/aa1092547508-hub/ledger-lens'

export default function Settings() {
  const { data, session, backend, addTx, notify, deleteMerchant } = useBook()
  const nav = useNav()
  const file = useRef<HTMLInputElement>(null)
  const [copied, setCopied] = useState(false)
  const [importing, setImporting] = useState(false)
  const [jsonText, setJsonText] = useState('')

  const runImport = async () => {
    if (!backend) return
    try {
      const n = await backend.importJson(session.book, JSON.parse(jsonText))
      notify(`已导入 ${n} 条数据`); setImporting(false); setJsonText('')
    } catch (e) { notify('导入失败：' + ((e as Error).message || 'JSON 格式不对')) }
  }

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
      <BooksCard />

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
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="ghost" onClick={() => void exportJson()}><Copy size={18} />{copied ? '已复制' : '复制全部数据 (JSON)'}</Button>
          {backend && <Button variant="ghost" onClick={() => setImporting(true)}><FileUp size={18} />导入 JSON</Button>}
        </div>
        {importing && backend && (
          <div className="mt-3 grid gap-2">
            <textarea value={jsonText} onChange={e => setJsonText(e.target.value)} rows={5} placeholder="把从 Claude 版看板「复制全部数据」得到的 JSON 粘贴到这里" className="w-full rounded-[10px] bg-panel-2 p-3 font-mono text-xs outline-none focus:ring-2 focus:ring-ink" />
            <div className="flex gap-2">
              <Button onClick={() => void runImport()} disabled={!jsonText.trim()}>导入到「{session.books.find(b => b.id === session.book)?.name}」</Button>
              <Button variant="ghost" onClick={() => setImporting(false)}>取消</Button>
            </div>
          </div>
        )}
      </Card>

      <Card title="关于">
        <p className="text-sm text-ink-2">LedgerLens v0.4 · 开源（MIT）· React + Tailwind。{session.mode === 'demo' ? '当前是演示模式，数据不会保存。' : ''}</p>
        {backend && <p className="mt-2 text-sm">已登录：{backend.account.email}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
        <a href={REPO_URL} target="_blank" rel="noreferrer" className="mt-3 inline-flex h-11 items-center gap-2 rounded-[10px] border border-hair px-4 text-[15px] font-medium hover:bg-panel-2"><Code2 size={18} />GitHub</a>
        {backend && <Button variant="ghost" onClick={() => void backend.logout()}><LogOut size={18} />退出登录</Button>}
        </div>
      </Card>
    </div>
  )
}

function BooksCard() {
  const { session, backend, setBook, notify } = useBook()
  const [name, setName] = useState('')
  const [members, setMembers] = useState<Member[] | null>(null)
  const [email, setEmail] = useState('')
  const current = session.books.find(b => b.id === session.book)
  const canShare = !!backend && !!current?.shared && !!current.owner

  useEffect(() => {
    setMembers(null)
    if (!backend || !current?.shared) return
    backend.members(current.id).then(setMembers).catch(() => setMembers([]))
  }, [backend, current?.id, current?.shared])

  const create = async () => {
    if (!backend || !name.trim()) return
    try { const id = await backend.createBook(name.trim()); setName(''); setBook(id); notify('已创建共享账本，可以邀请成员了') }
    catch (e) { notify((e as Error).message) }
  }
  const invite = async () => {
    if (!backend || !current) return
    try { await backend.invite(current.id, email.trim()); setEmail(''); setMembers(await backend.members(current.id)); notify('已添加成员') }
    catch (e) { notify((e as Error).message) }
  }
  const remove = async (m: Member) => {
    if (!backend || !current) return
    try { await backend.removeMember(current.id, m.id); setMembers(await backend.members(current.id)) }
    catch (e) { notify((e as Error).message) }
  }

  return (
    <Card title="账本" className="md:col-span-2">
      <div className="grid gap-2 sm:grid-cols-2">
        {session.books.map(b => {
          const Icon = b.shared ? Users : User
          const desc = backend
            ? (b.shared ? `共享账本 · ${b.members ?? 1} 人${b.owner ? ' · 你创建的' : ''}` : '私人账本，只有你能看到')
            : (b.shared ? '所有能打开这个链接、并有"可参与"权限的人都能看到和记账。适合家庭：建议单独开一个只分享给家人的副本。'
              : '只有你自己能看到。把链接分享给朋友，他们打开后会得到各自独立的私人账本。')
          return (
            <button key={b.id} type="button" aria-pressed={session.book === b.id} onClick={() => setBook(b.id)}
              className={cx('flex gap-3 rounded-[12px] border p-3 text-left transition', session.book === b.id ? 'border-ink bg-panel-2' : 'border-line hover:bg-panel-2')}>
              <Icon size={20} className="mt-0.5 shrink-0" />
              <span><b className="block font-semibold">{b.name}</b><span className="text-sm text-ink-2">{desc}</span></span>
            </button>
          )
        })}
      </div>
      {backend && (
        <div className="mt-4 grid gap-4 border-t border-line pt-4 md:grid-cols-2">
          <div>
            <div className="mb-2 text-sm font-medium">新建共享账本（家庭、情侣）</div>
            <div className="flex gap-2"><input value={name} onChange={e => setName(e.target.value)} placeholder="如 家庭账本" className="field" maxLength={60} /><Button onClick={() => void create()} disabled={!name.trim()}><Plus size={16} />新建</Button></div>
          </div>
          {current?.shared && (
            <div>
              <div className="mb-2 text-sm font-medium">「{current.name}」的成员</div>
              {members === null ? <Empty>加载中…</Empty> : (
                <ul className="mb-2">{members.map(m => (
                  <li key={m.id} className="flex items-center justify-between gap-2 border-b border-line py-1.5 text-[15px] last:border-0">
                    <span className="min-w-0 truncate">{m.email} <span className="text-xs text-ink-2">{m.role === 'owner' ? '创建者' : '成员'}</span></span>
                    {canShare && m.role !== 'owner' && <button type="button" aria-label={`移除 ${m.email}`} onClick={() => void remove(m)} className="grid size-9 place-items-center rounded-full text-ink-2 hover:bg-panel-2"><UserMinus size={16} /></button>}
                  </li>))}
                </ul>
              )}
              {canShare && <div className="flex gap-2"><input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="对方注册用的邮箱" className="field" /><Button onClick={() => void invite()} disabled={!email.includes('@')}>邀请</Button></div>}
              {canShare && <p className="mt-1 text-xs text-ink-2">对方要先在这个网站注册。</p>}
            </div>
          )}
        </div>
      )}
    </Card>
  )
}
