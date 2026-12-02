import { currentUser } from '@/server/auth'
import { hasDb } from '@/server/db'
import { fail, json } from '@/server/http'
import { COUNTIES, download, geocodeAreas, getMeta, setMeta, store } from '@/server/ppr'

export const maxDuration = 300

/** Weekly Vercel cron (GET) or a signed-in user (POST): pull this year's and last year's register for our counties. */
async function sync(minGapMs: number) {
  const prev = await getMeta('ppr_sync')
  if (prev && Date.now() - new Date(prev.at).getTime() < minGapMs) return json({ skipped: true, last: prev })
  const year = new Date().getFullYear()
  const report: string[] = []
  let added = 0
  for (const county of COUNTIES) for (const y of [year, year - 1]) {
    try { const sales = await download(y, county); const n = await store(sales); added += n; report.push(`${county} ${y}: ${sales.length} rows, ${n} new`) }
    catch (e) { report.push(`${county} ${y}: ${(e as Error).message}`) }
  }
  const geocoded = await geocodeAreas(60_000)
  const value = JSON.stringify({ added, geocoded, report })
  await setMeta('ppr_sync', value)
  return json({ added, geocoded, report })
}

export async function GET(req: Request) {
  if (!hasDb) return fail(503, 'no_database', 'DATABASE_URL is not set')
  const secret = process.env.CRON_SECRET
  if (secret && req.headers.get('authorization') !== `Bearer ${secret}`) return fail(401, 'unauthorized', 'cron only')
  return sync(6 * 3600_000)
}

export async function POST() {
  if (!hasDb) return fail(503, 'no_database', 'DATABASE_URL is not set')
  if (!(await currentUser())) return fail(401, 'unauthenticated', '请先登录')
  return sync(10 * 60_000)
}
