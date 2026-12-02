import { Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { EXPENSE_CATS, INCOME_CATS, KIND_LABEL, KIND_ORDER, TRANSFER, UNCATEGORISED } from '../core/categories'
import { eur, isoDate, isoMonth, num, round2, uid } from '../core/format'
import { merchantKey } from '../core/importing'
import type { Account, AccountKind, Goal, Holding, Rule, Tx, TxType } from '../core/types'
import { useBook } from '../data/BookProvider'
import { Button, Field, Seg, Sheet } from '../ui/kit'
import type { Editing } from '../ui/nav'

/** Two-tap delete so nothing disappears by accident. */
function DeleteBtn({ onConfirm }: { onConfirm(): void }) {
  const [armed, setArmed] = useState(false)
  return (
    <Button variant="danger" className="mr-auto" onClick={() => (armed ? onConfirm() : setArmed(true))}>
      <Trash2 size={16} />{armed ? '再点一次确认' : '删除'}
    </Button>
  )
}

function Footer({ onClose, onSave, canSave = true, del }: { onClose(): void; onSave(): void; canSave?: boolean; del?: () => void }) {
  return (
    <>
      {del && <DeleteBtn onConfirm={del} />}
      <Button variant="ghost" onClick={onClose}>取消</Button>
      <Button disabled={!canSave} onClick={onSave}>保存</Button>
    </>
  )
}

const numInput = (v: string | number, set: (s: string) => void, label: string, placeholder?: string) => (
  <input inputMode="decimal" value={v} onChange={e => set(e.target.value)} aria-label={label} placeholder={placeholder} className="field num" />
)

export function EditSheets({ editing, close }: { editing: Editing; close(): void }) {
  const e = editing
  const tx = e?.kind === 'tx' ? e.tx : undefined
  const acc = e?.kind === 'account' ? e : undefined
  const goal = e?.kind === 'goal' ? e : undefined
  const dep = e?.kind === 'deposit' ? e.item : undefined
  const hold = e?.kind === 'holding' ? e : undefined
  const rule = e?.kind === 'rule' ? e : undefined
  return (
    <>
      <TxSheet key={tx?.id || 'tx'} open={!!tx} tx={tx} onClose={close} />
      <AccountSheet key={acc ? acc.item?.id || 'new' : 'acc'} open={!!acc} item={acc?.item} onClose={close} />
      <GoalSheet key={goal ? goal.item?.id || 'new' : 'goal'} open={!!goal} item={goal?.item} onClose={close} />
      <DepositSheet key={dep?.id || 'dep'} open={!!dep} item={dep} onClose={close} />
      <HoldingSheet key={hold ? hold.item?.id || 'new' : 'hold'} open={!!hold} item={hold?.item} onClose={close} />
      <RuleSheet key={rule ? rule.item?.id || 'new' : 'rule'} open={!!rule} item={rule?.item} onClose={close} />
      <BudgetSheet key={e?.kind === 'budget' ? 'b-open' : 'b'} open={e?.kind === 'budget'} onClose={close} />
    </>
  )
}

/* ---------------- transaction ---------------- */

function TxSheet({ open, tx, onClose }: { open: boolean; tx?: Tx; onClose(): void }) {
  const { data, updateTx, deleteTx, saveMerchant, bulkUpdate, notify } = useBook()
  const [f, setF] = useState(() => ({ type: tx?.type || 'expense' as TxType, amount: String(tx?.amount ?? ''), cat: tx?.cat || UNCATEGORISED, date: tx?.date || isoDate(), note: tx?.note || '' }))
  const key = merchantKey(f.note)
  const [learn, setLearn] = useState(tx?.cat === UNCATEGORISED)
  if (!tx) return <Sheet open={false} onClose={onClose} title=""><span /></Sheet>
  const cats = [...(f.type === 'income' ? INCOME_CATS : EXPENSE_CATS), TRANSFER, UNCATEGORISED]
  const canLearn = !!key && f.cat !== UNCATEGORISED
  const save = async () => {
    await updateTx({ ...tx, ...f, amount: round2(num(f.amount)), note: f.note.trim().slice(0, 120) })
    if (learn && canLearn) {
      if (!data.merchants.some(m => m.match === key)) await saveMerchant({ id: uid(), match: key, cat: f.cat })
      const others = Object.values(data.months).flat().filter(t => t.id !== tx.id && t.cat === UNCATEGORISED && (t.note || '').toLowerCase().includes(key))
      if (others.length) { await bulkUpdate(others.map(t => ({ ...t, cat: f.cat }))); notify(`另外 ${others.length} 笔同商户交易也归到了"${f.cat}"`) }
    }
    onClose()
  }
  return (
    <Sheet open={open} onClose={onClose} title="编辑交易" footer={<Footer onClose={onClose} onSave={() => void save()} canSave={num(f.amount) > 0} del={() => { void deleteTx(tx.id); onClose() }} />}>
      <div className="grid gap-3">
        <Seg label="交易类型" value={f.type} onChange={type => setF({ ...f, type })} options={[['expense', '支出'], ['income', '收入']]} />
        <div className="grid grid-cols-2 gap-2">
          <Field label="金额 €">{numInput(f.amount, amount => setF({ ...f, amount }), '金额')}</Field>
          <Field label="日期"><input type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} className="field" /></Field>
        </div>
        <Field label="分类">
          <select value={f.cat} onChange={e => setF({ ...f, cat: e.target.value })} className="field">{cats.map(c => <option key={c}>{c}</option>)}</select>
        </Field>
        <Field label="商户 / 备注"><input value={f.note} onChange={e => setF({ ...f, note: e.target.value })} className="field" maxLength={120} /></Field>
        {canLearn && (
          <label className="flex items-start gap-2 rounded-[10px] bg-panel-2 p-3 text-sm">
            <input type="checkbox" checked={learn} onChange={e => setLearn(e.target.checked)} className="mt-0.5 size-4 accent-[var(--ink)]" />
            <span>以后备注里含"<b>{key}</b>"的交易，都自动归到"{f.cat}"</span>
          </label>
        )}
        {tx.src === 'recurring' && <p className="text-xs text-ink-2">这笔由周期规则自动生成。删除后本月不会再生成；要停用请到设置里改规则。</p>}
      </div>
    </Sheet>
  )
}

/* ---------------- account ---------------- */

function AccountSheet({ open, item, onClose }: { open: boolean; item?: Account; onClose(): void }) {
  const { saveAccount, deleteAccount } = useBook()
  const [f, setF] = useState({ name: item?.name || '', kind: (item?.kind || 'cash') as AccountKind, balance: String(item?.balance ?? ''), note: item?.note || '' })
  const save = () => { void saveAccount({ id: item?.id || uid(), name: f.name.trim().slice(0, 60), kind: f.kind, balance: round2(num(f.balance)), note: f.note.trim().slice(0, 120) }); onClose() }
  return (
    <Sheet open={open} onClose={onClose} title={item ? '修改账户' : '添加账户'} footer={<Footer onClose={onClose} onSave={save} canSave={!!f.name.trim()} del={item ? () => { void deleteAccount(item.id); onClose() } : undefined} />}>
      <div className="grid gap-3">
        <Field label="名称"><input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="如 AIB 活期、Revolut 储蓄" className="field" /></Field>
        <Field label="类型"><select value={f.kind} onChange={e => setF({ ...f, kind: e.target.value as AccountKind })} className="field">{KIND_ORDER.map(k => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></Field>
        <Field label="当前余额 €" hint={f.kind === 'debt' ? '负债填正数，计算净资产时会减去' : undefined}>{numInput(f.balance, balance => setF({ ...f, balance }), '余额')}</Field>
        <Field label="备注"><input value={f.note} onChange={e => setF({ ...f, note: e.target.value })} className="field" /></Field>
      </div>
    </Sheet>
  )
}

/* ---------------- goal ---------------- */

function GoalSheet({ open, item, onClose }: { open: boolean; item?: Goal; onClose(): void }) {
  const { saveGoal, deleteGoal } = useBook()
  const [f, setF] = useState({ name: item?.name || '', target: String(item?.target || ''), saved: String(item?.saved || ''), deadline: item?.deadline || '', note: item?.note || '' })
  const save = () => { void saveGoal({ id: item?.id || uid(), name: f.name.trim().slice(0, 60), target: round2(num(f.target)), saved: round2(num(f.saved)), deadline: f.deadline, note: f.note.trim().slice(0, 160) }); onClose() }
  return (
    <Sheet open={open} onClose={onClose} title={item ? '编辑目标' : '添加目标'} footer={<Footer onClose={onClose} onSave={save} canSave={!!f.name.trim()} del={item ? () => { void deleteGoal(item.id); onClose() } : undefined} />}>
      <div className="grid gap-3">
        <Field label="目标名称"><input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="如 买房首付、应急金" className="field" /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="目标金额 €">{numInput(f.target, target => setF({ ...f, target }), '目标金额')}</Field>
          <Field label="已存 €">{numInput(f.saved, saved => setF({ ...f, saved }), '已存金额')}</Field>
        </div>
        <Field label="截止月份"><input type="month" value={f.deadline} min={isoMonth()} onChange={e => setF({ ...f, deadline: e.target.value })} className="field" /></Field>
        <Field label="备注"><input value={f.note} onChange={e => setF({ ...f, note: e.target.value })} className="field" /></Field>
      </div>
    </Sheet>
  )
}

function DepositSheet({ open, item, onClose }: { open: boolean; item?: Goal; onClose(): void }) {
  const { saveGoal, notify } = useBook()
  const [amt, setAmt] = useState('')
  if (!item) return <Sheet open={false} onClose={onClose} title=""><span /></Sheet>
  const save = () => { const a = num(amt); void saveGoal({ ...item, saved: round2(num(item.saved) + a) }); notify(`"${item.name}" ${a >= 0 ? '存入' : '取出'} ${eur(Math.abs(a))}`); onClose() }
  return (
    <Sheet open={open} onClose={onClose} title={`存入 · ${item.name}`} footer={<Footer onClose={onClose} onSave={save} canSave={num(amt) !== 0} />}>
      <Field label="金额 €" hint={`目前已存 ${eur(num(item.saved))}。取出请填负数。`}>{numInput(amt, setAmt, '存入金额', '500')}</Field>
    </Sheet>
  )
}

/* ---------------- holding ---------------- */

function HoldingSheet({ open, item, onClose }: { open: boolean; item?: Holding; onClose(): void }) {
  const { saveHolding, deleteHolding } = useBook()
  const [f, setF] = useState({ ticker: item?.ticker || '', name: item?.name || '', shares: String(item?.shares ?? ''), cost: String(item?.cost ?? ''), price: String(item?.price ?? ''), currency: item?.currency || 'EUR' })
  const save = () => { void saveHolding({ id: item?.id || uid(), ticker: f.ticker.trim().toUpperCase().slice(0, 16), name: f.name.trim().slice(0, 60), shares: num(f.shares), cost: num(f.cost), price: num(f.price), currency: f.currency, updated: isoDate() }); onClose() }
  return (
    <Sheet open={open} onClose={onClose} title={item ? '修改持仓' : '添加持仓'} footer={<Footer onClose={onClose} onSave={save} canSave={!!f.ticker.trim()} del={item ? () => { void deleteHolding(item.id); onClose() } : undefined} />}>
      <div className="grid gap-3">
        <div className="grid grid-cols-2 gap-2">
          <Field label="代码"><input value={f.ticker} onChange={e => setF({ ...f, ticker: e.target.value })} placeholder="VWCE" className="field uppercase" /></Field>
          <Field label="币种"><select value={f.currency} onChange={e => setF({ ...f, currency: e.target.value })} className="field">{['EUR', 'USD', 'GBP', 'CNY'].map(c => <option key={c}>{c}</option>)}</select></Field>
        </div>
        <Field label="名称"><input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} className="field" /></Field>
        <div className="grid grid-cols-3 gap-2">
          <Field label="股数">{numInput(f.shares, shares => setF({ ...f, shares }), '股数')}</Field>
          <Field label="平均成本">{numInput(f.cost, cost => setF({ ...f, cost }), '平均成本')}</Field>
          <Field label="现价">{numInput(f.price, price => setF({ ...f, price }), '现价')}</Field>
        </div>
      </div>
    </Sheet>
  )
}

/* ---------------- recurring rule ---------------- */

function RuleSheet({ open, item, onClose }: { open: boolean; item?: Rule; onClose(): void }) {
  const { saveRule, deleteRule } = useBook()
  const [f, setF] = useState({ name: item?.name || '', type: (item?.type || 'expense') as TxType, cat: item?.cat || '房租/房贷', amount: String(item?.amount ?? ''), day: String(item?.day ?? 1), start: item?.start || isoMonth(), end: item?.end || '', active: item?.active ?? true })
  const cats = f.type === 'income' ? INCOME_CATS : EXPENSE_CATS
  const save = () => {
    const day = Math.min(28, Math.max(1, Math.round(num(f.day)) || 1))
    void saveRule({ id: item?.id || uid(), name: f.name.trim().slice(0, 60), type: f.type, cat: (cats as readonly string[]).includes(f.cat) ? f.cat : cats[0], amount: round2(num(f.amount)), day, start: f.start, end: f.end || undefined, active: f.active })
    onClose()
  }
  return (
    <Sheet open={open} onClose={onClose} title={item ? '编辑周期收支' : '添加周期收支'} footer={<Footer onClose={onClose} onSave={save} canSave={!!f.name.trim() && num(f.amount) > 0 && !!f.start} del={item ? () => { void deleteRule(item.id); onClose() } : undefined} />}>
      <div className="grid gap-3">
        <Seg label="规则类型" value={f.type} onChange={type => setF({ ...f, type, cat: (type === 'income' ? INCOME_CATS : EXPENSE_CATS)[0] })} options={[['expense', '支出'], ['income', '收入']]} />
        <Field label="名称"><input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="如 房租、工资、Spotify" className="field" /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="金额 €">{numInput(f.amount, amount => setF({ ...f, amount }), '金额')}</Field>
          <Field label="每月几号 (1–28)">{numInput(f.day, day => setF({ ...f, day }), '日期')}</Field>
        </div>
        <Field label="分类"><select value={f.cat} onChange={e => setF({ ...f, cat: e.target.value })} className="field">{cats.map(c => <option key={c}>{c}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="从哪个月开始"><input type="month" value={f.start} onChange={e => setF({ ...f, start: e.target.value })} className="field" /></Field>
          <Field label="到哪个月结束（可空）"><input type="month" value={f.end} onChange={e => setF({ ...f, end: e.target.value })} className="field" /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active} onChange={e => setF({ ...f, active: e.target.checked })} className="size-4 accent-[var(--ink)]" />启用</label>
        <p className="text-xs text-ink-2">开始月份早于本月时，会把之前漏掉的月份一起补记。</p>
      </div>
    </Sheet>
  )
}

/* ---------------- budget ---------------- */

function BudgetSheet({ open, onClose }: { open: boolean; onClose(): void }) {
  const { data, saveBudget } = useBook()
  const [f, setF] = useState<Record<string, string>>(() => Object.fromEntries(EXPENSE_CATS.map(c => [c, data.budget.cats?.[c] ? String(data.budget.cats[c]) : ''])))
  const [income, setIncome] = useState(data.budget.income ? String(data.budget.income) : '')
  const total = Object.values(f).reduce((s, v) => s + num(v), 0)
  const save = () => {
    const cats: Record<string, number> = {}
    for (const [c, v] of Object.entries(f)) if (num(v) > 0) cats[c] = round2(num(v))
    void saveBudget({ income: round2(num(income)), cats })
    onClose()
  }
  const rows: ReactNode[] = EXPENSE_CATS.map(c => (
    <label key={c} className="flex items-center justify-between gap-3 border-b border-line py-1.5 text-[15px] last:border-0">
      <span>{c}</span>
      <input inputMode="decimal" value={f[c]} onChange={e => setF({ ...f, [c]: e.target.value })} placeholder="—" aria-label={`${c} 预算`} className="num h-10 w-28 rounded-lg bg-panel-2 px-3 text-right outline-none focus:ring-2 focus:ring-ink" />
    </label>
  ))
  return (
    <Sheet open={open} onClose={onClose} title="每月预算" footer={<Footer onClose={onClose} onSave={save} />}>
      <div className="grid gap-3">
        <Field label="预计每月税后收入 €">{numInput(income, setIncome, '每月收入')}</Field>
        <div>{rows}</div>
        <p className="num text-sm text-ink-2">预算合计 {eur(total)}{num(income) > 0 ? ` · 计划结余 ${eur(num(income) - total)}` : ''}</p>
      </div>
    </Sheet>
  )
}
