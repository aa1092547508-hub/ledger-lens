import { AnimatePresence, motion } from 'motion/react'
import { Building2, Home, ListOrdered, Plus, Settings as Cog, Target, Users, Wallet } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { isoMonth } from './core/format'
import { useBook } from './data/BookProvider'
import AddSheet from './features/AddSheet'
import { EditSheets } from './features/Forms'
import Assets from './screens/Assets'
import Goals from './screens/Goals'
import HomeBuying from './screens/Home'
import Ledger from './screens/Ledger'
import Overview from './screens/Overview'
import Settings from './screens/Settings'
import { cx } from './ui/kit'
import { NavCtx, ROUTES, type Editing, type Nav, type Route } from './ui/nav'

const TABS: { id: Route; label: string; Icon: typeof Home }[] = [
  { id: 'overview', label: '概览', Icon: Home },
  { id: 'ledger', label: '账单', Icon: ListOrdered },
  { id: 'assets', label: '资产', Icon: Wallet },
  { id: 'goals', label: '目标', Icon: Target },
  { id: 'home', label: '买房', Icon: Building2 },
  { id: 'settings', label: '设置', Icon: Cog },
]
const PAGES: Record<Route, () => React.JSX.Element> = { overview: Overview, ledger: Ledger, assets: Assets, goals: Goals, home: HomeBuying, settings: Settings }

const readRoute = (): Route => { const h = location.hash.slice(1) as Route; return ROUTES.includes(h) ? h : 'overview' }

export default function App() {
  const { session, toast, notify } = useBook()
  const [route, setRoute] = useState<Route>(readRoute)
  const [editing, setEditing] = useState<Editing>(null)
  const [ledgerCat, setLedgerCat] = useState('')
  const [ledgerMonth, setLedgerMonth] = useState(isoMonth())

  useEffect(() => {
    const on = () => setRoute(readRoute())
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])

  const go = useCallback((r: Route, o?: { cat?: string; month?: string }) => {
    if (r === 'ledger') { setLedgerCat(o?.cat ?? ''); if (o?.month) setLedgerMonth(o.month) }
    if (location.hash.slice(1) !== r) location.hash = r
    else setRoute(r)
    scrollTo({ top: 0 })
  }, [])

  const nav: Nav = useMemo(() => ({ route, go, open: setEditing, ledgerCat, setLedgerCat, ledgerMonth, setLedgerMonth }), [route, go, ledgerCat, ledgerMonth])
  const Page = PAGES[route]
  const close = useCallback(() => setEditing(null), [])

  const current = session.books.find(b => b.id === session.book)
  const bookName = current?.name || ''
  const shared = !!current?.shared
  const status = session.mode === 'connecting' ? '正在连接…'
    : session.mode === 'demo' ? '演示数据 · 不会保存'
    : session.mode === 'signedout' ? '登录 Claude 后才能保存'
    : session.error ? `读取出错（${session.error}）`
    : session.stale ? '网络慢，数据可能不是最新'
    : !session.fresh ? '正在同步…' : ''

  return (
    <NavCtx.Provider value={nav}>
      <div className="min-h-dvh md:grid md:grid-cols-[220px_minmax(0,1fr)]">
        {/* desktop rail */}
        <aside className="sticky top-0 hidden h-dvh flex-col gap-1 bg-head p-4 text-white md:flex">
          <div className="mb-5 px-2 pt-1 font-display text-xl font-semibold">我的财务</div>
          {TABS.map(({ id, label, Icon }) => (
            <a key={id} href={'#' + id} aria-current={route === id ? 'page' : undefined}
              className={cx('relative flex h-11 items-center gap-3 rounded-[10px] px-3 text-[15px] transition', route === id ? 'text-white' : 'text-white/60 hover:text-white')}>
              {route === id && <motion.span layoutId="rail" className="absolute inset-0 rounded-[10px] bg-white/10" transition={{ type: 'spring', bounce: 0.15, duration: 0.4 }} />}
              <Icon size={19} className="relative" /><span className="relative">{label}</span>
            </a>
          ))}
          <button type="button" onClick={() => setEditing({ kind: 'add' })} className="mt-4 flex h-11 items-center justify-center gap-2 rounded-[10px] bg-white font-medium text-head transition hover:opacity-90"><Plus size={18} />记一笔</button>
          <div className="mt-auto px-2 text-xs text-white/50">{bookName}{status ? ` · ${status}` : ''}</div>
        </aside>

        <div className="min-w-0">
          {/* mobile header */}
          <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 bg-head px-4 text-white md:hidden">
            <span className="font-display text-lg font-semibold">{TABS.find(t => t.id === route)?.label}</span>
            <span className="flex items-center gap-1.5 truncate text-xs text-white/60">{shared && <Users size={14} />}{status || (shared || session.books.length > 2 ? bookName : '')}</span>
          </header>
          <header className="hidden items-baseline justify-between px-8 pt-7 md:flex">
            <h1 className="font-display text-[28px] font-semibold">{TABS.find(t => t.id === route)?.label}</h1>
            <span className="text-sm text-ink-2">{status}</span>
          </header>

          <main className="mx-auto max-w-[1180px] px-3 pt-3 pb-32 md:px-8 md:pt-5 md:pb-12">
            <AnimatePresence mode="wait">
              <motion.div key={route + session.book} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
                <Page />
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>

      {/* mobile tab bar + add button */}
      <nav aria-label="页面" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
        <div className="grid grid-cols-6">
          {TABS.map(({ id, label, Icon }) => (
            <a key={id} href={'#' + id} aria-current={route === id ? 'page' : undefined}
              className={cx('flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] transition', route === id ? 'text-ink' : 'text-ink-2')}>
              <Icon size={21} strokeWidth={route === id ? 2.3 : 1.8} />{label}
            </a>
          ))}
        </div>
      </nav>
      <motion.button type="button" aria-label="记一笔" onClick={() => setEditing({ kind: 'add' })} whileTap={{ scale: 0.92 }}
        className="fixed right-4 bottom-[calc(72px+env(safe-area-inset-bottom))] z-30 grid size-14 place-items-center rounded-full bg-ink text-panel shadow-[0_8px_24px_#0005] md:hidden">
        <Plus size={26} />
      </motion.button>

      <AddSheet open={editing?.kind === 'add'} initial={editing?.kind === 'add' ? editing.mode : undefined} onClose={close} />
      <EditSheets editing={editing} close={close} />

      <AnimatePresence>
        {toast && (
          <motion.div key={toast.id} role="status" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}
            className="fixed inset-x-0 bottom-[calc(140px+env(safe-area-inset-bottom))] z-[60] mx-auto flex w-max max-w-[92vw] items-center gap-3 rounded-full bg-head py-2 pr-2 pl-4 text-sm text-white shadow-lg md:bottom-8">
            <span>{toast.text}</span>
            {toast.undo && <button type="button" onClick={() => { toast.undo?.(); notify('已撤销') }} className="h-8 rounded-full px-3 font-medium text-[#ff8a80] hover:bg-white/10">撤销</button>}
          </motion.div>
        )}
      </AnimatePresence>
    </NavCtx.Provider>
  )
}
