import { geocode } from '@/server/geocode'
import { authed, body, fail, json } from '@/server/http'

/** Address → coordinates for a saved listing (OpenStreetMap Nominatim, cached). */
export const POST = authed(async (_user, req: Request) => {
  const b = await body<{ q?: string }>(req, 2000)
  const query = String(b?.q || '').trim()
  if (query.length < 3) return fail(400, 'invalid_argument', '请输入地址')
  const p = await geocode(/ireland/i.test(query) ? query : `${query}, Ireland`)
  if (!p) return fail(404, 'not_found', '没找到这个地址，可以在地图上点一下来定位')
  return json(p)
})
