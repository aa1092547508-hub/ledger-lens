import { parsePPR } from '@/src/core/ppr'
import { authed, fail, json } from '@/server/http'
import { geocodeAreas, store } from '@/server/ppr'

export const maxDuration = 120

/** Manual fallback: upload a CSV downloaded from propertypriceregister.ie (send the raw text). */
export const POST = authed(async (_user, req: Request) => {
  const buf = await req.arrayBuffer()
  if (buf.byteLength > 4_000_000) return fail(400, 'too_large', '文件太大，请按县、按年份分别下载上传')
  const text = new TextDecoder('windows-1252').decode(buf)
  const sales = parsePPR(text)
  if (!sales.length) return fail(400, 'invalid_argument', '没认出成交价登记册的格式')
  const added = await store(sales)
  const geocoded = await geocodeAreas(40_000)
  return json({ rows: sales.length, added, geocoded })
})
