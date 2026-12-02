import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { netWorth } from '../core/calc'
import { isoDate, isoMonth, num } from '../core/format'
import { byMonth, duePostings } from '../core/importing'
import { emptyBook, type Account, type BookData, type Budget, type Development, type Goal, type Holding, type Listing, type MerchantRule, type Report, type Rule, type Snapshot, type Tx } from '../core/types'
import { demoSeed } from './demo'
import { capability, hasRuntime, type ClaudeDb, type ClaudeUser, type Dictation, type Sample } from './runtime'
import { ClaudeStorage, MemoryStorage, type Row, type Storage } from './storage'

export type BookId = string
export type Mode = 'connecting' | 'claude' | 'demo' | 'signedout' | 'http'

export interface BookInfo { id: string; name: string; shared: boolean; owner?: boolean; members?: number }

export interface Member { id: string; email: string; role: string }

/** A non-Claude backend (the self-hosted Next.js + Postgres build). */
export interface Backend {
  books: BookInfo[]
  storageFor(book: string): Storage | null
  ai: Sample | null
  aiImages: boolean
  dictation: Dictation | null
  account: { email: string }
  logout(): Promise<void>
  createBook(name: string): Promise<string>
  members(book: string): Promise<Member[]>
  invite(book: string, email: string): Promise<void>
  removeMember(book: string, userId: string): Promise<void>
  importJson(book: string, data: unknown): Promise<number>
  home: HomeApi
}

export interface AreaStat { area: string; county: string; n: number; median: number; new_n: number; new_median: number | null; lat: number; lng: number }
export interface SoldSale { date: string; address: string; price: number; new_build: boolean; eircode: string }
export interface HomeApi {
  areas(months: number): Promise<{ areas: AreaStat[]; total: number; latest: string | null; sync: { value: string; at: string } | null; pending: number }>
  locateMore(): Promise<{ geocoded: number }>
  sales(area: string, months: number): Promise<SoldSale[]>
  geocode(q: string): Promise<{ lat: number; lng: number }>
  sync(): Promise<{ added?: number; geocoded?: number; report?: string[]; skipped?: boolean }>
  upload(file: File): Promise<{ rows: number; added: number; geocoded: number }>
}

const CLAUDE_BOOKS: BookInfo[] = [{ id: 'mine', name: '我的账本', shared: false }, { id: 'shared', name: '共享账本', shared: true }]

export interface Session {
  mode: Mode
  isOwner: boolean
  uid: string | null
  book: BookId
  books: BookInfo[]
  fresh: boolean
  stale: boolean
  error: string | null
  ai: Sample | null
  aiImages: boolean
  dictation: Dictation | null
}

type Toast = { id: number; text: string; undo?: () => void }

interface Ctx {
  data: BookData
  session: Session
  backend: Backend | null
  setBook(b: BookId): void
  toast: Toast | null
  notify(text: string, undo?: () => void): void
  addTx(list: Tx[]): Promise<void>
  updateTx(t: Tx): Promise<void>
  /** Update many transactions in place (same dates), one write per month. */
  bulkUpdate(list: Tx[]): Promise<void>
  deleteTx(id: string): Promise<void>
  saveAccount(a: Account): Promise<void>
  deleteAccount(id: string): Promise<void>
  saveGoal(g: Goal): Promise<void>
  deleteGoal(id: string): Promise<void>
  saveHolding(h: Holding): Promise<void>
  deleteHolding(id: string): Promise<void>
  saveBudget(b: Budget): Promise<void>
  saveRule(r: Rule): Promise<void>
  deleteRule(id: string): Promise<void>
  saveMerchant(m: MerchantRule): Promise<void>
  deleteMerchant(id: string): Promise<void>
  saveListing(l: Listing): Promise<void>
  deleteListing(id: string): Promise<void>
  saveDevelopment(d: Development): Promise<void>
  deleteDevelopment(id: string): Promise<void>
}

const BookCtx = createContext<Ctx | null>(null)
export const useBook = () => {
  const c = useContext(BookCtx)
  if (!c) throw new Error('useBook outside provider')
  return c
}

const COLS = ['months', 'accounts', 'snapshots', 'goals', 'holdings', 'reports', 'rules', 'merchants', 'listings', 'developments'] as const
type Col = (typeof COLS)[number]

function readBookPref(): BookId {
  try { return localStorage.getItem('ll.book') || 'mine' } catch { return 'mine' }
}

/** Where a book lives in the document store. Owner's own book stays at the root (v0.1 layout). */
function basePath(book: BookId, isOwner: boolean, uid: string | null): string | null {
  if (book === 'shared') return 'shared/main/'
  if (isOwner) return ''
  return uid ? `data/users/${uid}/main/` : null
}

const asTx = (r: Row): Tx[] => (Array.isArray(r.tx) ? (r.tx as Tx[]) : [])

export function BookProvider({ children, backend = null }: { children: ReactNode; backend?: Backend | null }) {
  const [claudeStorage, setStorage] = useState<Storage | null>(null)
  const [session, setSession] = useState<Session>({ mode: 'connecting', isOwner: false, uid: null, book: readBookPref(), books: CLAUDE_BOOKS, fresh: false, stale: false, error: null, ai: null, aiImages: false, dictation: null })
  const [data, setData] = useState<BookData>(emptyBook)
  const dataRef = useRef(data)
  dataRef.current = data
  const [toast, setToast] = useState<Toast | null>(null)

  const notify = useCallback((text: string, undo?: () => void) => setToast({ id: Date.now(), text, undo }), [])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), toast.undo ? 6000 : 2600)
    return () => clearTimeout(t)
  }, [toast])

  /* ---- connect ---- */
  useEffect(() => {
    if (!backend) return
    setSession(s => ({
      ...s, mode: 'http', isOwner: true, books: backend.books,
      book: backend.books.some(b => b.id === s.book) ? s.book : backend.books[0]?.id || '',
      ai: backend.ai, aiImages: backend.aiImages, dictation: backend.dictation,
    }))
  }, [backend])

  useEffect(() => {
    if (backend) return
    let dead = false
    ;(async () => {
      const [db, user, ai, dictation] = await Promise.all([capability<ClaudeDb>('db'), capability<ClaudeUser>('user'), capability<Sample>('sample'), capability<Dictation>('dictation')])
      const inClaude = hasRuntime()
      let aiImages = false
      try { aiImages = !!(ai?.limits && (await ai.limits())?.images) } catch { /* no images */ }
      const isOwner = (await user?.isOwner().catch(() => false)) ?? false
      const uid = (await user?.id().catch(() => null)) ?? null
      if (dead) return
      if (db) {
        setStorage(new ClaudeStorage(db))
        setSession(s => ({ ...s, mode: 'claude', isOwner, uid, ai, aiImages, dictation, book: s.book === 'shared' ? 'shared' : 'mine' }))
      } else {
        setStorage(new MemoryStorage(inClaude ? {} : demoSeed()))
        setSession(s => ({ ...s, mode: inClaude ? 'signedout' : 'demo', isOwner: !inClaude, uid, ai, aiImages, dictation, book: s.book === 'shared' ? 'shared' : 'mine' }))
      }
    })()
    return () => { dead = true }
  }, [backend])

  const active = useMemo(() => {
    if (backend) { const st = session.mode === 'http' ? backend.storageFor(session.book) : null; return st ? { storage: st, base: '' } : null }
    if (!claudeStorage || session.mode === 'connecting') return null
    const b = basePath(session.book, session.isOwner, session.uid)
    return b === null ? null : { storage: claudeStorage, base: b }
  }, [backend, claudeStorage, session.mode, session.book, session.isOwner, session.uid])
  const storage = active?.storage ?? null
  const base = active ? active.base : null

  /* ---- subscribe to the active book ---- */
  useEffect(() => {
    if (!storage || base === null) return
    setData(emptyBook())
    const fresh = new Set<string>()
    const need = COLS.length + 1
    setSession(s => ({ ...s, fresh: false, stale: false, error: null }))
    const timer = setTimeout(() => setSession(s => (s.fresh ? s : { ...s, stale: true })), 10_000)
    const mark = (k: string, f: boolean) => {
      if (!f || fresh.has(k)) return
      fresh.add(k)
      if (fresh.size === need) { clearTimeout(timer); setSession(s => ({ ...s, fresh: true, stale: false })) }
    }
    const fail = (code: string) => { clearTimeout(timer); setSession(s => ({ ...s, error: code })) }
    const put = (col: Col, rows: Row[]) => setData(d => {
      switch (col) {
        case 'months': return { ...d, months: Object.fromEntries(rows.map(r => [r.id, asTx(r)])) }
        case 'accounts': return { ...d, accounts: rows as unknown as Account[] }
        case 'snapshots': return { ...d, snaps: rows as unknown as Snapshot[] }
        case 'goals': return { ...d, goals: rows as unknown as Goal[] }
        case 'holdings': return { ...d, holdings: rows as unknown as Holding[] }
        case 'reports': return { ...d, reports: rows as unknown as Report[] }
        case 'rules': return { ...d, rules: rows as unknown as Rule[] }
        case 'merchants': return { ...d, merchants: rows as unknown as MerchantRule[] }
        case 'listings': return { ...d, listings: rows as unknown as Listing[] }
        case 'developments': return { ...d, developments: rows as unknown as Development[] }
      }
    })
    const offs = COLS.map(col => storage.watch(base + col, (rows, f) => { put(col, rows); mark(col, f) }, fail))
    offs.push(storage.watchDoc(base + 'budget/main', (row, f) => {
      setData(d => ({ ...d, budget: row ? { income: num(row.income), cats: (row.cats as Record<string, number>) || {} } : { cats: {} } }))
      mark('budget', f)
    }, fail))
    return () => { clearTimeout(timer); offs.forEach(o => o()) }
  }, [storage, base])

  /* ---- writes ---- */
  const write = useCallback(async (path: string, body: object | null) => {
    if (!storage || base === null) { notify('还没连上数据库，暂时无法保存'); return }
    try {
      if (body) await storage.set(base + path, body)
      else await storage.remove(base + path)
    } catch (e) {
      const code = (e as { code?: string })?.code || '未知错误'
      if (backend) { notify('保存失败：' + ((e as Error)?.message || code)); return }
      notify(code === 'invalid_argument' ? '没有写入权限（请让分享者把你设为"可参与"）' : code === 'quota_exceeded' ? '存储已满，请删除一些旧数据' : '保存失败：' + code)
    }
  }, [storage, base, notify, backend])

  const writeMonth = useCallback((m: string, tx: Tx[]) => {
    setData(d => ({ ...d, months: { ...d.months, [m]: tx } }))
    return write(`months/${m}`, { month: m, tx })
  }, [write])

  const addTx = useCallback(async (list: Tx[]) => {
    const groups = byMonth(list)
    await Promise.all(Object.entries(groups).map(([m, arr]) => {
      const existing = dataRef.current.months[m] || []
      const ids = new Set(existing.map(t => t.id))
      const merged = [...existing, ...arr.filter(t => !ids.has(t.id))]
      return writeMonth(m, merged)
    }))
  }, [writeMonth])

  const findTx = (id: string) => {
    for (const [m, tx] of Object.entries(dataRef.current.months)) { const t = tx.find(x => x.id === id); if (t) return { m, t } }
    return null
  }

  const deleteTx = useCallback(async (id: string) => {
    const hit = findTx(id)
    if (!hit) return
    await writeMonth(hit.m, dataRef.current.months[hit.m].filter(t => t.id !== id))
    notify('已删除一笔', () => { void addTx([hit.t]) })
  }, [writeMonth, addTx, notify])

  const updateTx = useCallback(async (t: Tx) => {
    const hit = findTx(t.id)
    const m = t.date.slice(0, 7)
    if (hit && hit.m !== m) await writeMonth(hit.m, dataRef.current.months[hit.m].filter(x => x.id !== t.id))
    const list = (dataRef.current.months[m] || []).filter(x => x.id !== t.id)
    await writeMonth(m, [...list, t])
  }, [writeMonth])

  const bulkUpdate = useCallback(async (list: Tx[]) => {
    const groups = byMonth(list)
    await Promise.all(Object.entries(groups).map(([m, arr]) => {
      const map = new Map(arr.map(t => [t.id, t]))
      return writeMonth(m, (dataRef.current.months[m] || []).map(t => map.get(t.id) || t))
    }))
  }, [writeMonth])

  function crud<T extends { id: string }>(col: Col, key: keyof BookData) {
    const save = async (item: T) => {
      const { id, ...body } = item
      setData(d => ({ ...d, [key]: [...(d[key] as unknown as T[]).filter(x => x.id !== id), item] }))
      await write(`${col}/${id}`, body)
    }
    const del = async (id: string) => {
      setData(d => ({ ...d, [key]: (d[key] as unknown as T[]).filter(x => x.id !== id) }))
      await write(`${col}/${id}`, null)
    }
    return [save, del] as const
  }

  const snapshot = useCallback(async (accounts: Account[]) => {
    const m = isoMonth(), n = netWorth(accounts)
    const snap = { month: m, net: Math.round(n.net), assets: Math.round(n.assets), debts: Math.round(n.debts), byKind: n.byKind, at: new Date().toISOString() }
    setData(d => ({ ...d, snaps: [...d.snaps.filter(s => s.id !== m), { id: m, ...snap }] }))
    await write(`snapshots/${m}`, snap)
  }, [write])

  const actions = useMemo(() => {
    const [saveAcc, delAcc] = crud<Account>('accounts', 'accounts')
    const [saveGoal, deleteGoal] = crud<Goal>('goals', 'goals')
    const [saveHolding, deleteHolding] = crud<Holding>('holdings', 'holdings')
    const [saveRule, deleteRule] = crud<Rule>('rules', 'rules')
    const [saveMerchant, deleteMerchant] = crud<MerchantRule>('merchants', 'merchants')
    const [saveListing, deleteListing] = crud<Listing>('listings', 'listings')
    const [saveDevelopment, deleteDevelopment] = crud<Development>('developments', 'developments')
    return {
      saveListing, deleteListing, saveDevelopment, deleteDevelopment,
      saveAccount: async (a: Account) => {
        const next = { ...a, updated: isoDate() }
        await saveAcc(next)
        await snapshot([...dataRef.current.accounts.filter(x => x.id !== a.id), next])
      },
      deleteAccount: async (id: string) => { await delAcc(id); await snapshot(dataRef.current.accounts.filter(x => x.id !== id)) },
      saveGoal, deleteGoal, saveHolding, deleteHolding, saveRule, deleteRule, saveMerchant, deleteMerchant,
      saveBudget: async (b: Budget) => { setData(d => ({ ...d, budget: b })); await write('budget/main', b) },
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [write, snapshot])

  /* ---- recurring rules: post what is due, once per book load ---- */
  const posted = useRef<string | null>(null)
  useEffect(() => {
    if (!session.fresh || base === null || posted.current === base) return
    posted.current = base
    const due = duePostings(dataRef.current.rules, dataRef.current.months)
    if (due.length) void addTx(due).then(() => notify(`已按周期规则自动入账 ${due.length} 笔`))
  }, [session.fresh, base, addTx, notify])

  const setBook = useCallback((book: BookId) => {
    try { localStorage.setItem('ll.book', book) } catch { /* ignore */ }
    posted.current = null
    setSession(s => ({ ...s, book }))
  }, [])

  const value: Ctx = { data, session, backend, setBook, toast, notify, addTx, updateTx, bulkUpdate, deleteTx, ...actions }
  return <BookCtx.Provider value={value}>{children}</BookCtx.Provider>
}
