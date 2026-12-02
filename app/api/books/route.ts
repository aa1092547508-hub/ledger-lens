import { q } from '@/server/db'
import { authed, body, fail, json } from '@/server/http'

/** Create a shared book. */
export const POST = authed(async (user, req: Request) => {
  const b = await body<{ name?: string }>(req, 1000)
  const name = String(b?.name || '').trim().slice(0, 60)
  if (!name) return fail(400, 'bad_name', '请输入账本名称')
  const [count] = await q<{ n: number }>('select count(*)::int as n from books where owner_id = $1', [user.id])
  if (count.n >= 20) return fail(400, 'too_many', '账本太多了')
  const [book] = await q<{ id: string }>('insert into books (name, owner_id) values ($1, $2) returning id', [name, user.id])
  await q("insert into members (book_id, user_id, role) values ($1, $2, 'owner')", [book.id, user.id])
  return json({ id: book.id })
})
