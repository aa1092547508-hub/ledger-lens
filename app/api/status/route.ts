import { hasDb } from '@/server/db'
import { json } from '@/server/http'

export function GET() {
  return json({ db: hasDb, ai: !!process.env.ANTHROPIC_API_KEY })
}
