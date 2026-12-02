import { NextResponse } from 'next/server'
import { hasDb } from './db'
import { currentUser, type User } from './auth'

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'cache-control': 'no-store' } })
export const fail = (status: number, code: string, message: string) => json({ code, message }, status)

/** Wraps a handler that needs a signed-in user. */
export function authed<A extends unknown[]>(fn: (user: User, ...a: A) => Promise<Response>) {
  return async (...a: A) => {
    if (!hasDb) return fail(503, 'no_database', '服务器还没连接数据库（DATABASE_URL）')
    try {
      const user = await currentUser()
      if (!user) return fail(401, 'unauthenticated', '请先登录')
      return await fn(user, ...a)
    } catch (e) {
      console.error(e)
      return fail(500, 'server_error', '服务器出错了，请稍后再试')
    }
  }
}

export async function body<T>(req: Request, maxBytes = 300_000): Promise<T | null> {
  const text = await req.text()
  if (text.length > maxBytes) return null
  try { return JSON.parse(text) as T } catch { return null }
}
