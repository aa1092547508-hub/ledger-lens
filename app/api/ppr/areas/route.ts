import { q } from '@/server/db'
import { authed, json } from '@/server/http'
import { getMeta, pendingAreas } from '@/server/ppr'

/** Median sold price per area for the last N months, with coordinates. */
export const GET = authed(async (_user, req: Request) => {
  const months = Math.min(60, Math.max(3, Number(new URL(req.url).searchParams.get('months')) || 12))
  const areas = await q(
    `select p.area, min(p.county) as county, count(*)::int as n,
            round(percentile_cont(0.5) within group (order by p.price))::int as median,
            (count(*) filter (where p.new_build))::int as new_n,
            round(percentile_cont(0.5) within group (order by p.price) filter (where p.new_build))::int as new_median,
            g.lat, g.lng
       from ppr p
       join geocache g on g.q = lower(p.area || ', ' || p.county || ', ireland')
      where p.sale_date > now() - make_interval(months => $1) and not p.not_full and g.lat is not null
      group by p.area, g.lat, g.lng
     having count(*) >= 3
      order by n desc limit 600`, [months])
  const [tot] = await q<{ n: number; latest: string | null }>('select count(*)::int as n, max(sale_date)::text as latest from ppr')
  return json({ areas, total: tot.n, latest: tot.latest, sync: await getMeta('ppr_sync'), pending: await pendingAreas() })
})
