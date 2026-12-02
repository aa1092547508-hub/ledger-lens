import { hashPassword, startSession } from '@/server/auth'
import { hasDb, q } from '@/server/db'
import { body, fail, json } from '@/server/http'

export async function POST(req: Request) {
  if (!hasDb) return fail(503, 'no_database', '服务器还没连接数据库（DATABASE_URL）')
  const b = await body<{ email?: string; password?: string }>(req, 2000)
  const email = String(b?.email || '').trim().toLowerCase()
  const password = String(b?.password || '')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return fail(400, 'bad_email', '邮箱格式不对')
  if (password.length < 8 || password.length > 200) return fail(400, 'weak_password', '密码至少 8 位')
  const [exists] = await q('select 1 from users where email = $1', [email])
  if (exists) return fail(409, 'email_taken', '这个邮箱已经注册过了，请直接登录')
  const [u] = await q<{ id: string }>('insert into users (email, pw) values ($1, $2) returning id', [email, await hashPassword(password)])
  const [book] = await q<{ id: string }>("insert into books (name, owner_id, personal) values ('我的账本', $1, true) returning id", [u.id])
  await q("insert into members (book_id, user_id, role) values ($1, $2, 'owner')", [book.id, u.id])
  await startSession(u.id)
  return json({ ok: true })
}
