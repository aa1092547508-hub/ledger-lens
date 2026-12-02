/* Thin, typed wrappers over the Claude artifact runtime (window.claude.use).
   Everything resolves null when the page runs outside Claude (local dev, another host). */

/* eslint-disable @typescript-eslint/no-explicit-any */
type Use = (name: string) => Promise<any>

function runtime(): { use: Use } | null {
  const c = (window as any).claude
  return c && typeof c.use === 'function' ? c : null
}

let ready: Promise<void> | null = null
/** Resolves once the runtime is present, or after ~1.5 s without it. */
function whenReady() {
  return (ready ||= (async () => { for (let i = 0; i < 15 && !runtime(); i++) await new Promise(r => setTimeout(r, 100)) })())
}
export const hasRuntime = () => !!runtime()

/** Waits briefly for the runtime to appear, then asks for a capability. */
export async function capability<T = any>(name: string): Promise<T | null> {
  await whenReady()
  const rt = runtime()
  if (!rt) return null
  try { return (await rt.use(name)) ?? null } catch { return null }
}

export interface DbError { code: string; message?: string }
export interface DocSnap { id: string; exists: boolean; data(): any; metadata: { fromCache: boolean; hasPendingWrites: boolean } }
export interface QuerySnap { docs: DocSnap[]; metadata: { fromCache: boolean } }
export interface DocRef { get(): Promise<DocSnap>; set(d: object): Promise<void>; delete(): Promise<void>; onSnapshot(n: (s: DocSnap) => void, e?: (e: DbError) => void): () => void }
export interface ColRef { onSnapshot(n: (s: QuerySnap) => void, e?: (e: DbError) => void): () => void }
export interface ClaudeDb { doc(path: string): DocRef; collection(path: string): ColRef }

export interface ClaudeUser {
  isOwner(): Promise<boolean>
  id(): Promise<string | null>
  can(name: string): Promise<boolean | null>
}

export interface Sample {
  (input: string | { role: 'user' | 'assistant'; content: string }[], opts?: {
    images?: Blob[]; modelTier?: 'quick' | 'default' | 'complex'; signal?: AbortSignal
    onText?: (p: { text: string; delta: string }) => void; cache?: boolean
  }): Promise<{ text: string; truncated?: boolean }>
  limits?: () => Promise<{ images?: boolean }>
}

export interface Dictation {
  start(): Promise<void>
  stop(): Promise<void>
  onPartial(cb: (p: { text: string }) => void): void
  onFinal(cb: (p: { text: string }) => void): void
  onState(cb: (p: { state: string; reason?: string }) => void): void
}
