import { createHash, createHmac, randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { cookies } from 'next/headers'
import { q } from './db'

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>
const COOKIE = 'll_session'
const MAX_AGE = 60 * 60 * 24 * 180

/** AUTH_SECRET is recommended; without it a secret is derived from the database URL so a fresh deploy just works. */
function secret(): string {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET
  const db = process.env.DATABASE_URL || process.env.POSTGRES_URL || ''
  return createHash('sha256').update('ledger-lens-session:' + db).digest('hex')
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await scrypt(pw, salt, 32)
  return `s1$${salt.toString('base64url')}$${key.toString('base64url')}`
}

export async function checkPassword(pw: string, stored: string): Promise<boolean> {
  const [v, s, k] = stored.split('$')
  if (v !== 's1' || !s || !k) return false
  const key = await scrypt(pw, Buffer.from(s, 'base64url'), 32)
  const want = Buffer.from(k, 'base64url')
  return want.length === key.length && timingSafeEqual(want, key)
}

const sign = (body: string) => createHmac('sha256', secret()).update(body).digest('base64url')

export async function startSession(uid: string) {
  const body = Buffer.from(JSON.stringify({ uid, exp: Date.now() + MAX_AGE * 1000 })).toString('base64url')
  ;(await cookies()).set(COOKIE, `${body}.${sign(body)}`, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: MAX_AGE })
}

export async function endSession() {
  ;(await cookies()).delete(COOKIE)
}

export interface User { id: string; email: string }

export async function currentUser(): Promise<User | null> {
  const raw = (await cookies()).get(COOKIE)?.value
  if (!raw) return null
  const [body, mac] = raw.split('.')
  if (!body || !mac) return null
  const want = Buffer.from(sign(body)), got = Buffer.from(mac)
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null
  try {
    const { uid, exp } = JSON.parse(Buffer.from(body, 'base64url').toString())
    if (typeof uid !== 'string' || Date.now() > exp) return null
    const [u] = await q<User>('select id, email from users where id = $1', [uid])
    return u || null
  } catch {
    return null
  }
}

/** Role of the user in the book, or null if not a member. */
export async function roleIn(bookId: string, uid: string): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/i.test(bookId)) return null
  const [m] = await q<{ role: string }>('select role from members where book_id = $1 and user_id = $2', [bookId, uid])
  return m?.role ?? null
}
