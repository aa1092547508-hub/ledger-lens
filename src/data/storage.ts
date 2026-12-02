/* Storage adapter. The app only talks to this interface, so a self-hosted build
   (e.g. Next.js + Postgres) can swap in its own implementation. */

import type { ClaudeDb } from './runtime'

export interface Row { id: string; [k: string]: unknown }
export interface Storage {
  readonly kind: 'claude' | 'memory' | 'http'
  /** Subscribe to a collection; `fresh` is true once the server has answered. */
  watch(collection: string, next: (rows: Row[], fresh: boolean) => void, fail: (code: string) => void): () => void
  watchDoc(path: string, next: (row: Row | null, fresh: boolean) => void, fail: (code: string) => void): () => void
  set(path: string, data: object): Promise<void>
  remove(path: string): Promise<void>
}

export class ClaudeStorage implements Storage {
  readonly kind = 'claude' as const
  private queue = new Map<string, Promise<unknown>>()
  constructor(private db: ClaudeDb) {}

  watch(collection: string, next: (rows: Row[], fresh: boolean) => void, fail: (code: string) => void) {
    return this.db.collection(collection).onSnapshot(
      s => next(s.docs.map(d => ({ ...(d.data() || {}), id: d.id })), !s.metadata.fromCache),
      e => fail(e?.code || 'unavailable'),
    )
  }
  watchDoc(path: string, next: (row: Row | null, fresh: boolean) => void, fail: (code: string) => void) {
    return this.db.doc(path).onSnapshot(
      d => next(d.exists ? { ...(d.data() || {}), id: d.id } : null, !d.metadata.fromCache),
      e => fail(e?.code || 'unavailable'),
    )
  }
  /** One write at a time per document, as the platform asks. */
  private serial<T>(path: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.queue.get(path) || Promise.resolve()
    const p = prev.catch(() => undefined).then(fn)
    this.queue.set(path, p)
    return p
  }
  set(path: string, data: object) { return this.serial(path, () => this.db.doc(path).set(data)) }
  remove(path: string) { return this.serial(path, () => this.db.doc(path).delete()) }
}

/** In-memory store for local preview and tests. */
export class MemoryStorage implements Storage {
  readonly kind = 'memory' as const
  private docs = new Map<string, Row>()
  private subs = new Set<() => void>()
  constructor(seed: Record<string, object> = {}) {
    for (const [p, d] of Object.entries(seed)) this.docs.set(p, { ...(d as object), id: p.split('/').pop()! })
  }
  private emit() { queueMicrotask(() => this.subs.forEach(f => f())) }
  watch(collection: string, next: (rows: Row[], fresh: boolean) => void) {
    const run = () => next([...this.docs.entries()].filter(([p]) => p.startsWith(collection + '/') && p.split('/').length === collection.split('/').length + 1).map(([, d]) => d), true)
    this.subs.add(run); run()
    return () => { this.subs.delete(run) }
  }
  watchDoc(path: string, next: (row: Row | null, fresh: boolean) => void) {
    const run = () => next(this.docs.get(path) || null, true)
    this.subs.add(run); run()
    return () => { this.subs.delete(run) }
  }
  async set(path: string, data: object) { this.docs.set(path, { ...JSON.parse(JSON.stringify(data)), id: path.split('/').pop()! }); this.emit() }
  async remove(path: string) { this.docs.delete(path); this.emit() }
}
