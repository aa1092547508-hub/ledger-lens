import { q } from '@/server/db'
import { authed, json } from '@/server/http'

export const GET = authed(async user => {
  const books = await q(
    `select b.id, b.name, b.personal, m.role, (b.owner_id = $1) as owner,
            (select count(*)::int from members x where x.book_id = b.id) as members
       from members m join books b on b.id = m.book_id
      where m.user_id = $1
      order by b.personal desc, b.created_at`, [user.id])
  return json({ user, books, ai: !!process.env.ANTHROPIC_API_KEY })
})
