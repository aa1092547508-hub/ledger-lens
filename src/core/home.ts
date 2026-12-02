import { num } from './format'
import type { Listing, ListingStatus, Viewing } from './types'

export const CRITERIA = [
  ['light', '采光'], ['quiet', '安静'], ['commute', '交通通勤'], ['condition', '房屋状况'],
  ['area', '社区环境'], ['layout', '户型'], ['energy', '能耗/保暖'],
] as const

export const STATUS: Record<ListingStatus, string> = {
  watching: '关注中', booked: '约了看房', viewed: '已看', offer: '已出价', dropped: '放弃',
}
export const STATUS_ORDER: ListingStatus[] = ['offer', 'viewed', 'booked', 'watching', 'dropped']

export const HOME_TYPES = ['半独立 Semi-D', '联排 Terraced', '独立 Detached', '公寓 Apartment', '复式 Duplex', '平房 Bungalow']
export const BERS = ['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'C1', 'C2', 'C3', 'D1', 'D2', 'E1', 'E2', 'F', 'G', 'Exempt']

export function viewingScore(v: Viewing): number | null {
  const xs = Object.values(v.scores || {}).map(num).filter(x => x > 0)
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null
}

/** Average over all viewings of a listing. */
export function listingScore(l: Listing): number | null {
  const xs = (l.viewings || []).map(viewingScore).filter((x): x is number => x != null)
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null
}

export function perSqm(l: Listing): number | null {
  return num(l.sqm) > 0 && num(l.price) > 0 ? num(l.price) / num(l.sqm) : null
}

/** Price relative to the area's median sold price, e.g. +0.08 = 8% above. */
export function vsMedian(price: number, median: number | null | undefined): number | null {
  return median && price ? price / median - 1 : null
}

/** Record a price change in the listing's history. */
export function withPrice(l: Listing, price: number, date: string): Listing {
  const hist = [...(l.priceHistory || [])]
  if (!hist.length && l.price && l.price !== price) hist.push({ date: l.added || date, price: l.price })
  if (!hist.length || hist[hist.length - 1].price !== price) hist.push({ date, price })
  return { ...l, price, priceHistory: hist }
}

/** Search links on the property portals for an area (opened by the user; nothing is scraped). */
export function portalLinks(county: string) {
  const c = county.toLowerCase().replace(/^co\.?\s*/i, '').trim().replace(/[^a-z]+/g, '-')
  return {
    daft: `https://www.daft.ie/property-for-sale/${c}`,
    daftNew: `https://www.daft.ie/new-homes-for-sale/${c}`,
    myhome: `https://www.myhome.ie/residential/${c}/property-for-sale`,
  }
}
