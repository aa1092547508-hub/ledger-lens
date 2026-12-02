'use client'
import { motion } from 'motion/react'
import { Loader2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import App from '../App'
import { BookProvider, type Backend, type BookInfo, type Member } from '../data/BookProvider'
import { Button, Field, Seg } from '../ui/kit'
import { api, ApiError, HttpStorage, httpSample, webDictation } from './http'

interface Me { user: { id: string; email: string }; books: { id: string; name: string; personal: boolean; owner: boolean; members: number }[]; ai: boolean }

/** Root of the self-hosted build: session check → login or the app. */
export default function WebApp() {
  const [me, setMe] = useState<Me | null>(null)
  const [state, setState] = useState<'loading' | 'login' | 'ready' | 'error'>('loading')
  const [error, setError] = useState('')
  const stores = useRef(new Map<string, HttpStorage>())

  const load = useCallback(async () => {
    try {
      const m = await api<Me>('/api/me')
      setMe(m); setState('ready')
    } catch (e) {
      const err = e as ApiError
      if (err.status === 401) { setMe(null); stores.current.clear(); setState('login') }
      else { setError(err.message); setState('error') }
    }
  }, [])
  useEffect(() => { void load() }, [load])

  const backend = useMemo<Backend | null>(() => {
    if (!me) return null
    const storageFor = (id: string) => {
      if (!me.books.some(b => b.id === id)) return null
      let s = stores.current.get(id)
      if (!s) { s = new HttpStorage(id, () => setState('login')); stores.current.set(id, s) }
      return s
    }
    const books: BookInfo[] = me.books.map(b => ({ id: b.id, name: b.name, shared: !b.personal, owner: b.owner, members: b.members }))
    return {
      books, storageFor,
      ai: me.ai ? httpSample() : null,
      aiImages: me.ai,
      dictation: webDictation(),
      account: { email: me.user.email },
      async logout() { await api('/api/auth/logout', { method: 'POST' }); stores.current.clear(); setMe(null); setState('login') },
      async createBook(name) { const { id } = await api<{ id: string }>('/api/books', { body: { name } }); await load(); return id },
      async members(book) { return (await api<{ members: Member[] }>(`/api/books/${book}/members`)).members },
      async invite(book, email) { await api(`/api/books/${book}/members`, { body: { email } }); await load() },
      async removeMember(book, userId) { await api(`/api/books/${book}/members`, { method: 'DELETE', body: { userId } }); await load() },
      home: {
        areas: months => api(`/api/ppr/areas?months=${months}`),
        sales: async (area, months) => (await api<{ sales: import('../data/BookProvider').SoldSale[] }>(`/api/ppr/sales?area=${encodeURIComponent(area)}&months=${months}`)).sales,
        geocode: q => api('/api/geocode', { body: { q } }),
        sync: () => api('/api/ppr/sync', { method: 'POST' }),
        locateMore: () => api('/api/ppr/geocode', { method: 'POST' }),
        async upload(file) {
          const r = await fetch('/api/ppr/upload', { method: 'POST', body: await file.arrayBuffer(), credentials: 'same-origin' })
          const d = await r.json().catch(() => ({}))
          if (!r.ok) throw new ApiError(d.code || 'unavailable', d.message || '上传失败', r.status)
          return d
        },
      },
      async importJson(book, raw) {
        const st = storageFor(book)
        if (!st) throw new Error('找不到账本')
        const d = raw as Record<string, unknown>
        const ops: [string, object][] = []
        for (const [m, tx] of Object.entries((d.months as Record<string, unknown[]>) || {})) if (Array.isArray(tx) && tx.length) ops.push([`months/${m}`, { month: m, tx }])
        const cols: [string, string][] = [['accounts', 'accounts'], ['snaps', 'snapshots'], ['goals', 'goals'], ['holdings', 'holdings'], ['reports', 'reports'], ['rules', 'rules'], ['merchants', 'merchants'], ['listings', 'listings'], ['developments', 'developments']]
        for (const [key, col] of cols) for (const item of (d[key] as { id?: string }[]) || []) {
          if (!item?.id) continue
          const { id, ...rest } = item
          ops.push([`${col}/${id}`, rest])
        }
        if (d.budget && typeof d.budget === 'object') ops.push(['budget/main', d.budget as object])
        if (!ops.length) throw new Error('JSON 里没有可导入的数据')
        for (const [p, body] of ops) await st.set(p, body)
        return ops.length
      },
    }
  }, [me, load])

  if (state === 'loading') return <Splash />
  if (state === 'error') return <Splash text={error} retry={() => { setState('loading'); void load() }} />
  if (state === 'login' || !backend) return <Login onDone={() => { setState('loading'); void load() }} />
  return <BookProvider backend={backend}><App /></BookProvider>
}

function Splash({ text, retry }: { text?: string; retry?: () => void }) {
  return (
    <div className="grid min-h-dvh place-items-center p-6 text-center">
      {text ? <div className="grid gap-3"><p>{text}</p>{retry && <Button onClick={retry}>重试</Button>}</div> : <Loader2 className="animate-spin" />}
    </div>
  )
}

function Login({ onDone }: { onDone(): void }) {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const submit = async () => {
    setBusy(true); setErr('')
    try { await api(`/api/auth/${mode}`, { body: { email, password: pw } }); onDone() }
    catch (e) { setErr((e as Error).message) }
    finally { setBusy(false) }
  }
  return (
    <div className="grid min-h-dvh place-items-center bg-head px-4 py-10">
      <motion.form initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} onSubmit={e => { e.preventDefault(); void submit() }}
        className="card grid w-full max-w-[400px] gap-4 p-6">
        <div>
          <div className="font-display text-[28px] font-semibold leading-tight">我的财务</div>
          <p className="mt-1 text-sm text-ink-2">拍张小票就能记账。看清钱花在哪、离目标还差多少。</p>
        </div>
        <Seg<'login' | 'signup'> label="登录或注册" value={mode} onChange={setMode} options={[['login', '登录'], ['signup', '注册']]} />
        <Field label="邮箱"><input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} className="field" /></Field>
        <Field label="密码" hint={mode === 'signup' ? '至少 8 位' : undefined}>
          <input type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required minLength={mode === 'signup' ? 8 : 1} value={pw} onChange={e => setPw(e.target.value)} className="field" />
        </Field>
        {err && <p className="text-sm text-red">{err}</p>}
        <Button type="submit" disabled={busy} className="h-12">{busy ? <Loader2 className="animate-spin" size={18} /> : mode === 'login' ? '登录' : '注册并开始'}</Button>
        <p className="text-xs text-ink-2">开源项目 · 数据存在这个网站自己的数据库里。</p>
      </motion.form>
    </div>
  )
}
