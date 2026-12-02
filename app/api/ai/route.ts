import { authed, body, fail, json } from '@/server/http'

export const maxDuration = 60

const MODELS: Record<string, string> = {
  quick: process.env.ANTHROPIC_MODEL_QUICK || 'claude-haiku-5-5',
  default: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
}

/** Extract transactions: { prompt, images: [{ media_type, data(base64) }], tier } → { text } */
export const POST = authed(async (_user, req: Request) => {
  const key = process.env.ANTHROPIC_API_KEY
  if (!key) return fail(503, 'not_configured', '服务器还没配置 AI（需要在 Vercel 里设置 ANTHROPIC_API_KEY）')
  const b = await body<{ prompt?: string; images?: { media_type: string; data: string }[]; tier?: string }>(req, 4_200_000)
  if (!b?.prompt) return fail(400, 'invalid_argument', '请求太大或格式不对（图片请少于 4 张）')
  const images = (b.images || []).slice(0, 4).filter(i => /^image\/(jpeg|png|webp|gif)$/.test(i.media_type) && typeof i.data === 'string')
  const content = [
    ...images.map(i => ({ type: 'image', source: { type: 'base64', media_type: i.media_type, data: i.data } })),
    { type: 'text', text: String(b.prompt).slice(0, 12000) },
  ]
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: MODELS[b.tier === 'quick' && !images.length ? 'quick' : 'default'], max_tokens: 4000, messages: [{ role: 'user', content }] }),
  })
  if (r.status === 429) return fail(429, 'rate_limited', '请求太频繁，稍等再试')
  if (!r.ok) { console.error('anthropic', r.status, await r.text()); return fail(502, 'ai_error', 'AI 服务暂时不可用') }
  const data = await r.json() as { content?: { type: string; text?: string }[] }
  return json({ text: (data.content || []).filter(c => c.type === 'text').map(c => c.text).join('') })
})
