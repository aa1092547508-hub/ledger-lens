import { roleIn } from '@/server/auth'
import { q } from '@/server/db'
import { authed, body, fail, json } from '@/server/http'

type Ctx = { params: Promise<{ id: string }> }
const SEG = /^[A-Za-z0-9_\-.:@+~]{1,200}$/
const validPath = (p: unknown): p is string =>
  typeof p === 'string' && p.length <= 400 && p.split('/').length % 2 === 0 && p.split('/').every(s => SEG.test(s) && s !== '.' && s !== '..')

/** Every document in the book. Books are small (one document per month of transactions). */
export const GET = authed(async (user, _req: Request, ctx: Ctx) => {
  const { id } = await ctx.params
  if (!(await roleIn(id, user.id))) return fail(404, 'not_found', '找不到这个账本')
  const docs = await q('select path, data, updated_at from docs where book_id = $1', [id])
  return json({ docs })
})

/** { op: 'set', path, data } or { op: 'delete', path } */
export const POST = authed(async (user, req: Request, ctx: Ctx) => {
  const { id } = await ctx.params
  if (!(await roleIn(id, user.id))) return fail(404, 'not_found', '找不到这个账本')
  const b = await body<{ op?: string; path?: string; data?: unknown }>(req, 270_000)
  if (!b || !validPath(b.path)) return fail(400, 'invalid_argument', '数据格式不对或太大')
  if (b.op === 'delete') {
    await q('delete from docs where book_id = $1 and path = $2', [id, b.path])
    return json({ ok: true })
  }
  if (b.op !== 'set' || !b.data || typeof b.data !== 'object' || Array.isArray(b.data)) return fail(400, 'invalid_argument', '数据格式不对')
  const [n] = await q<{ n: number }>('select count(*)::int as n from docs where book_id = $1', [id])
  if (n.n >= 25000) return fail(400, 'quota_exceeded', '这个账本的数据已满')
  await q(
    `insert into docs (book_id, path, data, updated_at) values ($1, $2, $3::jsonb, now())
     on conflict (book_id, path) do update set data = excluded.data, updated_at = now()`,
    [id, b.path, JSON.stringify(b.data)])
  return json({ ok: true })
})
