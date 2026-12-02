import { checkPassword, startSession } from '@/server/auth'
import { hasDb, q } from '@/server/db'
import { body, fail, json } from '@/server/http'

export async function POST(req: Request) {
  if (!hasDb) return fail(503, 'no_database', '服务器还没连接数据库（DATABASE_URL）')
  const b = await body<{ email?: string; password?: string }>(req, 2000)
  const email = String(b?.email || '').trim().toLowerCase()
  const [u] = await q<{ id: string; pw: string }>('select id, pw from users where email = $1', [email])
  if (!u || !(await checkPassword(String(b?.password || ''), u.pw))) return fail(401, 'bad_credentials', '邮箱或密码不对')
  await startSession(u.id)
  return json({ ok: true })
}
