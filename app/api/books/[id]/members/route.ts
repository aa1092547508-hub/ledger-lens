import { roleIn } from '@/server/auth'
import { q } from '@/server/db'
import { authed, body, fail, json } from '@/server/http'

type Ctx = { params: Promise<{ id: string }> }

export const GET = authed(async (user, _req: Request, ctx: Ctx) => {
  const { id } = await ctx.params
  if (!(await roleIn(id, user.id))) return fail(404, 'not_found', '找不到这个账本')
  const members = await q('select u.id, u.email, m.role from members m join users u on u.id = m.user_id where m.book_id = $1 order by m.role desc, u.email', [id])
  return json({ members })
})

/** Owner adds an existing user by email. */
export const POST = authed(async (user, req: Request, ctx: Ctx) => {
  const { id } = await ctx.params
  if ((await roleIn(id, user.id)) !== 'owner') return fail(403, 'forbidden', '只有账本创建者能邀请成员')
  const [book] = await q<{ personal: boolean }>('select personal from books where id = $1', [id])
  if (book?.personal) return fail(400, 'personal_book', '私人账本不能共享，请新建一个共享账本')
  const b = await body<{ email?: string }>(req, 1000)
  const email = String(b?.email || '').trim().toLowerCase()
  const [u] = await q<{ id: string }>('select id from users where email = $1', [email])
  if (!u) return fail(404, 'no_user', '这个邮箱还没注册。请对方先打开网站注册，再邀请')
  await q("insert into members (book_id, user_id, role) values ($1, $2, 'editor') on conflict do nothing", [id, u.id])
  return json({ ok: true })
})

/** Owner removes a member, or a member leaves. */
export const DELETE = authed(async (user, req: Request, ctx: Ctx) => {
  const { id } = await ctx.params
  const role = await roleIn(id, user.id)
  const b = await body<{ userId?: string }>(req, 1000)
  const target = String(b?.userId || '')
  if (!role || (role !== 'owner' && target !== user.id)) return fail(403, 'forbidden', '没有权限')
  if (role === 'owner' && target === user.id) return fail(400, 'owner_cannot_leave', '创建者不能退出自己的账本')
  await q('delete from members where book_id = $1 and user_id = $2', [id, target])
  return json({ ok: true })
})
