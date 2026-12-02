/* Turns photos, screenshots, speech or free text into draft transactions using the
   viewer's own Claude (the artifact `sample` capability). Nothing is stored here:
   images are only sent for this one request. */

import { EXPENSE_CATS, INCOME_CATS, TRANSFER, UNCATEGORISED } from '../core/categories'
import { isoDate, num, round2, uid } from '../core/format'
import type { Tx } from '../core/types'
import type { Sample } from './runtime'

export interface Draft extends Tx { currency: string; keep: boolean; dupe?: boolean }

const ALL_CATS = [...EXPENSE_CATS, ...INCOME_CATS, TRANSFER, UNCATEGORISED]

function instructions(today: string, text: string, imageCount: number) {
  return `你是记账助手。从用户提供的${imageCount ? `${imageCount} 张图片（小票、发票或银行 App 交易截图）` : ''}${imageCount && text ? '和' : ''}${text ? '文字' : ''}里提取交易记录。今天是 ${today}，用户在爱尔兰，默认货币 EUR。

规则：
- 小票/发票：整张只记一笔，金额用实付总额（含税），商户名用店名。
- 银行截图：每一行交易记一笔；忽略 Pending / Declined / Reverted 的交易；忽略余额数字。
- 文字或语音：例如"午饭 12.5，地铁 2.6"记两笔。没写日期就用今天；"昨天"等相对日期换算成具体日期。
- 截图里没有年份时，取不晚于今天的最近日期。
- type：花钱是 "expense"，收到钱是 "income"。自己账户之间互转、给 Revolut 充值、信用卡还款，cat 用 "${TRANSFER}"。
- amount 一律为正数，保留两位小数。
- cat 必须从这个列表里选一个：${ALL_CATS.join('、')}。拿不准就用 "${UNCATEGORISED}"。
- merchant 用简短商户名或描述（原文，不要翻译）。

只输出 JSON，不要任何其他文字：
{"transactions":[{"date":"YYYY-MM-DD","type":"expense","amount":12.5,"currency":"EUR","merchant":"Tesco","cat":"食品杂货"}],"note":"看不清或有疑问时写在这里，否则为空字符串"}
${text ? `\n用户的文字：\n"""${text.slice(0, 4000)}"""` : ''}`
}

/** Downscale a photo so requests stay small and fast. */
export async function shrinkImage(file: Blob, max = 1600): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
    if (scale === 1 && file.size < 1_500_000) return file
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale)
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
    return await new Promise<Blob>(res => c.toBlob(b => res(b || file), 'image/jpeg', 0.85))
  } catch {
    return file
  }
}

function parseJson(text: string): { transactions?: unknown[]; note?: string } {
  const s = text.indexOf('{'), e = text.lastIndexOf('}')
  if (s < 0 || e <= s) throw new Error('AI 没有返回可读的结果')
  return JSON.parse(text.slice(s, e + 1))
}

export async function extract(sample: Sample, input: { text: string; images: Blob[] }, onProgress?: (s: string) => void, signal?: AbortSignal): Promise<{ drafts: Draft[]; note: string }> {
  const today = isoDate()
  const images = await Promise.all(input.images.map(f => shrinkImage(f)))
  const res = await sample(instructions(today, input.text.trim(), images.length), {
    images: images.length ? images : undefined,
    modelTier: images.length ? 'default' : 'quick',
    cache: false,
    signal,
    onText: p => onProgress?.(p.text),
  })
  const out = parseJson(res.text)
  const drafts: Draft[] = []
  for (const raw of out.transactions || []) {
    const r = raw as Record<string, unknown>
    const amount = round2(Math.abs(num(r.amount)))
    if (!amount) continue
    const date = typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.date <= today ? r.date : today
    const type = r.type === 'income' ? 'income' : 'expense'
    const cat = typeof r.cat === 'string' && ALL_CATS.includes(r.cat as never) ? r.cat : UNCATEGORISED
    const currency = typeof r.currency === 'string' && /^[A-Z]{3}$/.test(r.currency) ? r.currency : 'EUR'
    const merchant = String(r.merchant ?? '').trim().slice(0, 120)
    drafts.push({ id: uid(), date, type, cat, amount, note: currency !== 'EUR' ? `${merchant} (${currency})`.trim() : merchant, src: 'ai', currency, keep: true })
  }
  return { drafts, note: String(out.note || '') }
}
