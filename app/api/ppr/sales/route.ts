import { q } from '@/server/db'
import { authed, json } from '@/server/http'

/** Recent sales in one area. */
export const GET = authed(async (_user, req: Request) => {
  const u = new URL(req.url)
  const area = String(u.searchParams.get('area') || '').slice(0, 100)
  const months = Math.min(60, Math.max(3, Number(u.searchParams.get('months')) || 24))
  const sales = await q(
    `select sale_date::text as date, address, price, new_build, not_full, eircode
       from ppr where area = $1 and sale_date > now() - make_interval(months => $2)
      order by sale_date desc limit 150`, [area, months])
  return json({ sales })
})
