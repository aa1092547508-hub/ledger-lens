import { currentUser } from '@/server/auth'
import { hasDb } from '@/server/db'
import { fail, json } from '@/server/http'
import { geocodeAreas } from '@/server/ppr'

export const maxDuration = 300

/** Daily cron: locate up to ~200 more areas (Nominatim allows 1 request per second). */
export async function GET(req: Request) {
  if (!hasDb) return fail(503, 'no_database', 'DATABASE_URL is not set')
  const secret = process.env.CRON_SECRET
  if (secret && req.headers.get('authorization') !== `Bearer ${secret}`) return fail(401, 'unauthorized', 'cron only')
  return json({ geocoded: await geocodeAreas(240_000) })
}

/** While someone has the map open: locate a few more areas. */
export async function POST() {
  if (!hasDb) return fail(503, 'no_database', 'DATABASE_URL is not set')
  if (!(await currentUser())) return fail(401, 'unauthenticated', '请先登录')
  return json({ geocoded: await geocodeAreas(40_000) })
}
