import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import {
  Car, CircleDollarSign, Clapperboard, Gift, HandCoins, HeartPulse, Home, Landmark, Plane, Plug, Receipt,
  Repeat, ShieldCheck, ShoppingBag, ShoppingCart, TrainFront, TrendingUp, Utensils, Wallet, HelpCircle, ArrowLeftRight,
} from 'lucide-react'

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ')

export function Card({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('card', className)}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          {title && <h2 className="font-display text-[17px] font-semibold leading-tight">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'solid' | 'ghost' | 'soft' | 'danger'; size?: 'md' | 'sm' }
export function Button({ variant = 'solid', size = 'md', className, ...p }: BtnProps) {
  return (
    <button
      type="button"
      {...p}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-[10px] font-medium transition active:scale-[.98] disabled:opacity-40 disabled:active:scale-100',
        size === 'md' ? 'h-11 px-4 text-[15px]' : 'h-9 px-3 text-sm',
        variant === 'solid' && 'bg-ink text-panel hover:opacity-90',
        variant === 'ghost' && 'border border-hair hover:bg-panel-2',
        variant === 'soft' && 'bg-panel-2 hover:bg-line',
        variant === 'danger' && 'border border-red text-red hover:bg-red/10',
        className,
      )}
    />
  )
}

export function Seg<const T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange(v: T): void; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-[10px] bg-panel-2 p-1">
      {options.map(([v, l]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
          className={cx('relative h-9 min-w-20 rounded-lg px-3 text-sm font-medium transition', value === v ? 'text-panel' : 'text-ink-2')}>
          {value === v && <motion.span layoutId={'seg-' + label} className="absolute inset-0 rounded-lg bg-ink" transition={{ type: 'spring', bounce: 0.15, duration: 0.35 }} />}
          <span className="relative">{l}</span>
        </button>
      ))}
    </div>
  )
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="grid gap-1.5 text-sm text-ink-2">
      <span>{label}</span>
      {children}
      {hint && <span className="text-xs">{hint}</span>}
    </label>
  )
}

export function Bar({ value, max, over, className }: { value: number; max: number; over?: boolean; className?: string }) {
  const p = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <div className={cx('h-1.5 overflow-hidden rounded-full bg-line', className)}>
      <motion.div className={cx('h-full rounded-full', over ? 'bg-red' : 'bg-ink')} initial={{ width: 0 }} animate={{ width: p + '%' }} transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }} />
    </div>
  )
}

export function Ring({ pct, size = 56, stroke = 6 }: { pct: number; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0 -rotate-90" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={stroke} />
      <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--ink)" strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - Math.min(1, pct)) }} transition={{ duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }} />
    </svg>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-3 text-sm text-ink-2">{children}</p>
}

/** Bottom sheet on phones, centred dialog on wide screens. */
export function Sheet({ open, onClose, title, children, footer, wide }: { open: boolean; onClose(): void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    addEventListener('keydown', k)
    const prev = document.activeElement as HTMLElement | null
    setTimeout(() => ref.current?.querySelector<HTMLElement>('input,select,textarea,button:not([data-close])')?.focus(), 60)
    return () => { removeEventListener('keydown', k); prev?.focus?.() }
  }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal aria-labelledby={id}>
          <motion.div className="absolute inset-0 bg-black/45" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div ref={ref}
            className={cx('relative flex max-h-[92dvh] w-full flex-col rounded-t-[20px] bg-panel shadow-2xl sm:rounded-[20px]', wide ? 'sm:max-w-[640px]' : 'sm:max-w-[460px]')}
            initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: 'spring', bounce: 0.12, duration: 0.4 }}>
            <div className="flex items-center justify-between px-5 pt-4 pb-2">
              <h2 id={id} className="font-display text-lg font-semibold">{title}</h2>
              <button type="button" data-close onClick={onClose} aria-label="关闭" className="grid size-10 place-items-center rounded-full hover:bg-panel-2"><X size={20} /></button>
            </div>
            <div className="overflow-y-auto px-5 pb-4">{children}</div>
            {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3 pb-[max(12px,env(safe-area-inset-bottom))]">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

const ICONS: Record<string, typeof Wallet> = {
  '房租/房贷': Home, '水电网': Plug, '食品杂货': ShoppingCart, '外出就餐': Utensils, '交通通勤': TrainFront, '汽车/学车': Car,
  '保险': ShieldCheck, '订阅': Repeat, '购物': ShoppingBag, '娱乐': Clapperboard, '旅行': Plane, '医疗': HeartPulse,
  '给家里': Gift, '其他支出': Receipt, '工资': Landmark, '奖金': CircleDollarSign, '投资收益': TrendingUp, '其他收入': HandCoins,
  '转账': ArrowLeftRight, '未分类': HelpCircle,
}
export function CatIcon({ cat, size = 36 }: { cat: string; size?: number }) {
  const I = ICONS[cat] || Wallet
  return (
    <span className={cx('grid shrink-0 place-items-center rounded-full', cat === '未分类' ? 'bg-red/12 text-red' : 'bg-panel-2 text-ink')} style={{ width: size, height: size }}>
      <I size={size * 0.48} strokeWidth={1.8} />
    </span>
  )
}

export function Delta({ value, goodWhenUp = true, fmt }: { value: number; goodWhenUp?: boolean; fmt(n: number): string }) {
  if (!value) return <span className="text-ink-2">持平</span>
  const up = value > 0, good = up === goodWhenUp
  return <span className={good ? 'text-good' : 'text-red'}>{up ? '▲' : '▼'} {fmt(Math.abs(value))}</span>
}
