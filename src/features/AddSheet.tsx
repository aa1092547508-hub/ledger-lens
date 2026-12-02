import { AnimatePresence, motion } from 'motion/react'
import { Camera, Check, ImagePlus, Loader2, Mic, MicOff, Sparkles, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { EXPENSE_CATS, INCOME_CATS, TRANSFER, UNCATEGORISED } from '../core/categories'
import { eur, isoDate, num, round2, uid } from '../core/format'
import { applyMerchantRules, dedupe } from '../core/importing'
import type { Tx, TxType } from '../core/types'
import { extract, type Draft } from '../data/ai'
import { useBook } from '../data/BookProvider'
import type { Dictation } from '../data/runtime'
import { Button, CatIcon, cx, Seg, Sheet } from '../ui/kit'

const catsFor = (t: TxType) => (t === 'income' ? [...INCOME_CATS, TRANSFER] : [...EXPENSE_CATS, TRANSFER])

/* Dictation handlers can only be registered on the namespace, so fan them out. */
const dictListeners = new Set<(kind: 'partial' | 'final' | 'state', v: string) => void>()
let dictWired = false
function wireDictation(d: Dictation) {
  if (dictWired) return
  dictWired = true
  d.onPartial(p => dictListeners.forEach(f => f('partial', p.text)))
  d.onFinal(p => dictListeners.forEach(f => f('final', p.text)))
  d.onState(p => dictListeners.forEach(f => f('state', p.state)))
}

export default function AddSheet({ open, onClose, initial = 'ai' }: { open: boolean; onClose(): void; initial?: 'ai' | 'manual' }) {
  const { session } = useBook()
  const aiOk = !!session.ai
  const [mode, setMode] = useState<'ai' | 'manual'>(aiOk ? initial : 'manual')
  useEffect(() => { if (open) setMode(aiOk ? initial : 'manual') }, [open, initial, aiOk])
  return (
    <Sheet open={open} onClose={onClose} title="记一笔" wide>
      {aiOk && <div className="mb-4"><Seg<'ai' | 'manual'> label="记账方式" value={mode} onChange={setMode} options={[['ai', '智能识别'], ['manual', '手动']]} /></div>}
      {mode === 'ai' && aiOk ? <AiAdd onDone={onClose} /> : <ManualAdd onDone={onClose} />}
      {!aiOk && <p className="mt-3 text-xs text-ink-2">{session.mode === 'http' ? 'AI 识别还没启用：在 Vercel 里设置 ANTHROPIC_API_KEY 后，就能拍小票、截图或说一句话自动记账。' : '在 Claude 里打开这个页面，可以拍小票、截图或说一句话自动记账。'}</p>}
    </Sheet>
  )
}

/* ---------------- manual ---------------- */

function ManualAdd({ onDone }: { onDone(): void }) {
  const { addTx, notify } = useBook()
  const [type, setType] = useState<TxType>('expense')
  const [amount, setAmount] = useState('')
  const [cat, setCat] = useState<string>('食品杂货')
  const [date, setDate] = useState(isoDate())
  const [note, setNote] = useState('')
  const [again, setAgain] = useState(false)
  const cats = catsFor(type)
  useEffect(() => { if (!cats.includes(cat as never)) setCat(cats[0]) }, [type]) // eslint-disable-line react-hooks/exhaustive-deps
  const amt = num(amount)
  const save = async () => {
    if (!(amt > 0)) return
    await addTx([{ id: uid(), date: date || isoDate(), type, cat, amount: round2(amt), note: note.trim().slice(0, 120), src: 'manual' }])
    notify(`已记 ${type === 'income' ? '收入' : '支出'} ${eur(amt, 2)}`)
    if (again) { setAmount(''); setNote('') } else onDone()
  }
  return (
    <form className="grid gap-4" onSubmit={e => { e.preventDefault(); void save() }}>
      <Seg<TxType> label="收支类型" value={type} onChange={setType} options={[['expense', '支出'], ['income', '收入']]} />
      <div className="flex items-baseline gap-2 border-b-2 border-ink pb-1">
        <span className="font-display text-3xl font-semibold text-ink-2">€</span>
        <input autoFocus inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" aria-label="金额"
          className="num w-full bg-transparent font-display text-4xl font-semibold outline-none placeholder:text-hair" />
      </div>
      <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-5">
        {cats.map(c => (
          <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)}
            className={cx('flex flex-col items-center gap-1 rounded-[12px] py-2 text-xs transition', cat === c ? 'bg-ink text-panel' : 'hover:bg-panel-2')}>
            <CatIcon cat={c} size={32} />
            <span className="w-full truncate px-0.5 text-center">{c}</span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <input type="date" value={date} max={isoDate()} onChange={e => setDate(e.target.value)} className="field" aria-label="日期" />
        <input value={note} onChange={e => setNote(e.target.value)} placeholder="商户/备注" className="field" aria-label="备注" maxLength={120} />
      </div>
      <div className="flex items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm text-ink-2"><input type="checkbox" checked={again} onChange={e => setAgain(e.target.checked)} className="size-4 accent-[var(--ink)]" />保存后继续记</label>
        <Button type="submit" disabled={!(amt > 0)} className="min-w-28">保存</Button>
      </div>
    </form>
  )
}

/* ---------------- AI ---------------- */

type Phase = 'input' | 'working' | 'review'

function AiAdd({ onDone }: { onDone(): void }) {
  const { session, data, addTx, notify } = useBook()
  const [files, setFiles] = useState<{ f: File; url: string }[]>([])
  const [text, setText] = useState('')
  const [partial, setPartial] = useState('')
  const [listening, setListening] = useState(false)
  const [phase, setPhase] = useState<Phase>('input')
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [progress, setProgress] = useState('')
  const pick = useRef<HTMLInputElement>(null)
  const cam = useRef<HTMLInputElement>(null)
  const abort = useRef<AbortController | null>(null)

  useEffect(() => () => { files.forEach(x => URL.revokeObjectURL(x.url)); abort.current?.abort() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const d = session.dictation
    if (!d) return
    wireDictation(d)
    const f = (kind: 'partial' | 'final' | 'state', v: string) => {
      if (kind === 'partial') setPartial(v)
      else if (kind === 'final') { setText(t => (t ? t + '，' : '') + v); setPartial('') }
      else setListening(v === 'listening')
    }
    dictListeners.add(f)
    return () => { dictListeners.delete(f) }
  }, [session.dictation])

  const toggleMic = () => {
    const d = session.dictation
    if (!d) return
    if (listening) { void d.stop().catch(() => undefined); return }
    d.start().catch((e: { code?: string }) => { if (e?.code === 'not_granted') notify('没有麦克风权限，可以直接打字') })
  }

  const addFiles = (list: FileList | null) => {
    if (!list) return
    const imgs = [...list].filter(f => f.type.startsWith('image/')).slice(0, 4 - files.length)
    setFiles(fs => [...fs, ...imgs.map(f => ({ f, url: URL.createObjectURL(f) }))])
  }

  const run = async () => {
    if (!session.ai || (!files.length && !text.trim())) return
    setPhase('working'); setError(''); setProgress('')
    abort.current = new AbortController()
    try {
      const { drafts, note } = await extract(session.ai, { text, images: files.map(x => x.f) }, t => setProgress(t), abort.current.signal)
      const existing = Object.values(data.months).flat()
      const withRules = applyMerchantRules(drafts, data.merchants) as Draft[]
      const { dupes } = dedupe(withRules, existing)
      const dupeIds = new Set(dupes.map(d => d.id))
      setDrafts(withRules.map(d => (dupeIds.has(d.id) ? { ...d, dupe: true, keep: false } : d)))
      setNote(note)
      setPhase('review')
    } catch (e) {
      const code = (e as { code?: string })?.code
      setError(code === 'rate_limited' ? '请求太频繁，稍等一会儿再试' : code === 'not_granted' ? '需要允许这个页面使用 Claude 才能识别' : (e as Error)?.message || '识别失败，请重试')
      setPhase('input')
    }
  }

  const upd = (id: string, p: Partial<Draft>) => setDrafts(ds => ds.map(d => (d.id === id ? { ...d, ...p } : d)))
  const chosen = drafts.filter(d => d.keep && num(d.amount) > 0)
  const total = chosen.reduce((s, d) => s + (d.type === 'income' ? 1 : -1) * num(d.amount), 0)
  const save = async () => {
    const tx: Tx[] = chosen.map(({ id, date, type, cat, amount, note }) => ({ id, date, type, cat, amount: round2(num(amount)), note, src: 'ai' }))
    await addTx(tx)
    notify(`已入账 ${tx.length} 笔`)
    onDone()
  }

  if (phase === 'working') return (
    <div className="grid place-items-center gap-3 py-12 text-center">
      <Loader2 className="animate-spin" size={28} />
      <div className="font-medium">正在识别{files.length ? ` ${files.length} 张图片` : ''}…</div>
      <div className="text-sm text-ink-2">{progress ? `已读到 ${(progress.match(/"amount"/g) || []).length} 笔` : '通常需要 5–15 秒'}</div>
      <Button variant="ghost" size="sm" onClick={() => { abort.current?.abort(); setPhase('input') }}>取消</Button>
    </div>
  )

  if (phase === 'review') return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between text-sm"><span>识别到 <b>{drafts.length}</b> 笔，勾选要入账的</span>
        <button type="button" className="text-ink-2 hover:underline" onClick={() => setPhase('input')}>返回修改</button></div>
      {note && <p className="rounded-[10px] bg-panel-2 px-3 py-2 text-sm text-ink-2">{note}</p>}
      <ul className="grid gap-2">
        <AnimatePresence initial={false}>
          {drafts.map(d => (
            <motion.li layout key={d.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
              className={cx('rounded-[12px] border p-3 transition', d.keep ? 'border-hair' : 'border-line opacity-60')}>
              <div className="flex items-center gap-2.5">
                <button type="button" aria-pressed={d.keep} aria-label={d.keep ? '不入账' : '入账'} onClick={() => upd(d.id, { keep: !d.keep })}
                  className={cx('grid size-7 shrink-0 place-items-center rounded-full border-2', d.keep ? 'border-ink bg-ink text-panel' : 'border-hair')}>{d.keep && <Check size={15} strokeWidth={3} />}</button>
                <input value={d.note || ''} onChange={e => upd(d.id, { note: e.target.value })} aria-label="商户" className="min-w-0 flex-1 bg-transparent text-[15px] font-medium outline-none" />
                <button type="button" onClick={() => upd(d.id, { type: d.type === 'income' ? 'expense' : 'income' })} className={cx('shrink-0 text-lg font-semibold', d.type === 'income' ? 'text-good' : '')} aria-label="切换收支">{d.type === 'income' ? '+' : '−'}</button>
                <input inputMode="decimal" value={String(d.amount)} onChange={e => upd(d.id, { amount: e.target.value as unknown as number })} aria-label="金额"
                  className="num w-24 shrink-0 rounded-lg bg-panel-2 px-2 py-1.5 text-right font-semibold outline-none" />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 pl-9">
                <input type="date" value={d.date} max={isoDate()} onChange={e => upd(d.id, { date: e.target.value })} aria-label="日期" className="h-9 rounded-lg bg-panel-2 px-2 text-sm" />
                <select value={d.cat} onChange={e => upd(d.id, { cat: e.target.value })} aria-label="分类" className={cx('h-9 rounded-lg bg-panel-2 px-2 text-sm', d.cat === UNCATEGORISED && 'text-red')}>
                  {[...catsFor(d.type), UNCATEGORISED].map(c => <option key={c}>{c}</option>)}
                </select>
                {d.dupe && <span className="rounded-full bg-red/12 px-2 py-0.5 text-xs text-red">可能已记过</span>}
                {d.currency !== 'EUR' && <span className="rounded-full bg-panel-2 px-2 py-0.5 text-xs">原币 {d.currency}，金额请换算成欧元</span>}
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {!drafts.length && <p className="py-4 text-center text-sm text-ink-2">没识别到交易。换一张更清晰的图，或者直接写"午饭 12.5"。</p>}
      <div className="sticky bottom-0 flex items-center justify-between gap-3 border-t border-line bg-panel pt-3">
        <span className="num text-sm text-ink-2">{chosen.length} 笔 · 净额 {total < 0 ? '−' : '+'}{eur(Math.abs(total), 2)}</span>
        <Button disabled={!chosen.length} onClick={() => void save()}>入账 {chosen.length} 笔</Button>
      </div>
    </div>
  )

  return (
    <div className="grid gap-4">
      <input ref={pick} type="file" accept="image/*" multiple hidden onChange={e => { addFiles(e.target.files); e.target.value = '' }} />
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={e => { addFiles(e.target.files); e.target.value = '' }} />
      {session.aiImages && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => cam.current?.click()} className="flex flex-col items-center gap-2 rounded-[14px] border-2 border-dashed border-hair py-6 hover:bg-panel-2">
            <Camera size={26} /><span className="font-medium">拍小票</span><span className="text-xs text-ink-2">整张小票记一笔</span>
          </button>
          <button type="button" onClick={() => pick.current?.click()} className="flex flex-col items-center gap-2 rounded-[14px] border-2 border-dashed border-hair py-6 hover:bg-panel-2">
            <ImagePlus size={26} /><span className="font-medium">选截图</span><span className="text-xs text-ink-2">银行 App 交易列表，可多张</span>
          </button>
        </div>
      )}
      {files.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {files.map(x => (
            <div key={x.url} className="relative size-20 shrink-0 overflow-hidden rounded-[10px] bg-panel-2">
              <img src={x.url} alt="待识别图片" className="size-full object-cover" />
              <button type="button" aria-label="移除图片" onClick={() => { URL.revokeObjectURL(x.url); setFiles(fs => fs.filter(y => y.url !== x.url)) }}
                className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-black/60 text-white"><X size={14} /></button>
            </div>
          ))}
        </div>
      )}
      <div className="relative">
        <textarea value={text + (partial ? (text ? '，' : '') + partial : '')} onChange={e => { setText(e.target.value); setPartial('') }} rows={3}
          placeholder={'或者直接写/说：\n午饭 12.5，地铁 2.6，昨天 Tesco 买菜 43'} aria-label="用文字描述交易"
          className="w-full resize-none rounded-[12px] bg-panel-2 p-3 pr-14 text-[16px] outline-none focus:ring-2 focus:ring-ink" />
        {session.dictation && (
          <button type="button" onClick={toggleMic} aria-label={listening ? '停止语音输入' : '语音输入'}
            className={cx('absolute right-2 bottom-3 grid size-10 place-items-center rounded-full transition', listening ? 'animate-pulse bg-red text-white' : 'bg-ink text-panel')}>
            {listening ? <MicOff size={18} /> : <Mic size={18} />}
          </button>
        )}
      </div>
      {error && <p className="text-sm text-red">{error}</p>}
      <Button onClick={() => void run()} disabled={!files.length && !text.trim()} className="h-12"><Sparkles size={18} />识别并预览</Button>
      <p className="text-xs text-ink-2">图片只用于这一次识别，不会保存。识别结果入账前可以逐条修改。</p>
    </div>
  )
}
