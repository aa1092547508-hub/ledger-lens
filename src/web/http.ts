/* Backend adapters for the self-hosted (Next.js + Postgres) build. */
import type { Dictation, Sample } from '../data/runtime'
import type { Row, Storage } from '../data/storage'

export class ApiError extends Error {
  constructor(public code: string, message: string, public status = 0) { super(message) }
}

export async function api<T = unknown>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  let r: Response
  try {
    r = await fetch(path, {
      method: init?.method || (init?.body ? 'POST' : 'GET'),
      headers: init?.body ? { 'content-type': 'application/json' } : undefined,
      body: init?.body ? JSON.stringify(init.body) : undefined,
      credentials: 'same-origin',
      cache: 'no-store',
    })
  } catch {
    throw new ApiError('unavailable', '网络连不上，请检查网络')
  }
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new ApiError(data.code || 'unavailable', data.message || `请求失败（${r.status}）`, r.status)
  return data as T
}

const last = (p: string) => p.split('/').pop()!

/** Keeps one book's documents in memory, refreshes on focus and every 20 s, writes through the API. */
export class HttpStorage implements Storage {
  readonly kind = 'http' as const
  private rows = new Map<string, Row>()
  private loaded = false
  private subs = new Set<() => void>()
  private fails = new Set<(code: string) => void>()
  private timer: ReturnType<typeof setInterval> | null = null
  private writes = 0
  private gen = 0

  constructor(private bookId: string, private onUnauthorized: () => void) {}

  private emit() { this.subs.forEach(f => f()) }

  async refresh() {
    const gen = this.gen
    try {
      const { docs } = await api<{ docs: { path: string; data: object }[] }>(`/api/books/${this.bookId}/docs`)
      if (this.writes > 0 || gen !== this.gen) return // a local write is newer than this read
      this.rows = new Map(docs.map(d => [d.path, { ...d.data, id: last(d.path) }]))
      this.loaded = true
      this.emit()
    } catch (e) {
      const err = e as ApiError
      if (err.status === 401) this.onUnauthorized()
      else if (!this.loaded) this.fails.forEach(f => f(err.code))
    }
  }

  private onVis = () => { if (document.visibilityState === 'visible') void this.refresh() }
  private start() {
    if (this.timer) return
    void this.refresh()
    this.timer = setInterval(() => { if (document.visibilityState === 'visible') void this.refresh() }, 20_000)
    document.addEventListener('visibilitychange', this.onVis)
  }
  private stopIfIdle() {
    if (this.subs.size || !this.timer) return
    clearInterval(this.timer); this.timer = null
    document.removeEventListener('visibilitychange', this.onVis)
  }

  private sub(run: () => void, fail: (code: string) => void) {
    this.subs.add(run); this.fails.add(fail)
    if (this.loaded) run()
    this.start()
    return () => { this.subs.delete(run); this.fails.delete(fail); this.stopIfIdle() }
  }

  watch(collection: string, next: (rows: Row[], fresh: boolean) => void, fail: (code: string) => void) {
    const depth = collection.split('/').length + 1
    return this.sub(() => next([...this.rows.entries()].filter(([p]) => p.startsWith(collection + '/') && p.split('/').length === depth).map(([, r]) => r), true), fail)
  }
  watchDoc(path: string, next: (row: Row | null, fresh: boolean) => void, fail: (code: string) => void) {
    return this.sub(() => next(this.rows.get(path) || null, true), fail)
  }

  private async write(path: string, body: object) {
    this.writes++; this.gen++
    try { await api(`/api/books/${this.bookId}/docs`, { body: { path, ...body } }) }
    catch (e) {
      if ((e as ApiError).status === 401) this.onUnauthorized()
      throw e
    } finally { this.writes-- }
  }
  async set(path: string, data: object) {
    this.rows.set(path, { ...JSON.parse(JSON.stringify(data)), id: last(path) }); this.emit()
    await this.write(path, { op: 'set', data })
  }
  async remove(path: string) {
    this.rows.delete(path); this.emit()
    await this.write(path, { op: 'delete' })
  }
}

const toBase64 = (b: Blob) => new Promise<string>((res, rej) => {
  const r = new FileReader()
  r.onload = () => res(String(r.result).split(',')[1] || '')
  r.onerror = rej
  r.readAsDataURL(b)
})

/** Same shape as the artifact `sample` capability, served by /api/ai. */
export function httpSample(): Sample {
  const fn = (async (input, opts) => {
    const prompt = typeof input === 'string' ? input : input.map(m => m.content).join('\n')
    const images = await Promise.all((opts?.images || []).slice(0, 4).map(async b => ({ media_type: b.type || 'image/jpeg', data: await toBase64(b) })))
    const { text } = await api<{ text: string }>('/api/ai', { body: { prompt, images, tier: opts?.modelTier } })
    opts?.onText?.({ text, delta: text })
    return { text }
  }) as Sample
  fn.limits = async () => ({ images: true })
  return fn
}

/** Browser speech recognition (Chrome, Safari) behind the artifact Dictation interface. */
export function webDictation(): Dictation | null {
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition
  if (!Ctor) return null
  let rec: SR | null = null
  const cb = { partial: (_: { text: string }) => {}, final: (_: { text: string }) => {}, state: (_: { state: string; reason?: string }) => {} }
  return {
    async start() {
      rec = new Ctor()
      rec.lang = 'zh-CN'; rec.interimResults = true; rec.continuous = false
      rec.onresult = e => {
        let interim = ''
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i]
          if (r.isFinal) cb.final({ text: r[0].transcript }); else interim += r[0].transcript
        }
        cb.partial({ text: interim })
      }
      rec.onerror = e => { if (e.error === 'not-allowed') throw Object.assign(new Error('not_granted'), { code: 'not_granted' }) }
      rec.onend = () => cb.state({ state: 'idle', reason: 'stopped' })
      rec.start()
      cb.state({ state: 'listening' })
    },
    async stop() { rec?.stop() },
    onPartial(f) { cb.partial = f },
    onFinal(f) { cb.final = f },
    onState(f) { cb.state = f },
  }
}

interface SR {
  lang: string; interimResults: boolean; continuous: boolean
  onresult: (e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void
  onerror: (e: { error: string }) => void
  onend: () => void
  start(): void; stop(): void
}
