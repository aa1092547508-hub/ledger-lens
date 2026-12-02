// Data model. Field names match v0.1 so existing documents keep working.

export type TxType = 'income' | 'expense'

export interface Tx {
  id: string
  date: string // YYYY-MM-DD
  type: TxType
  cat: string
  amount: number // always positive
  note?: string
  src?: 'manual' | 'csv' | 'ai' | 'recurring'
}

/** One document per month: months/YYYY-MM */
export interface MonthDoc {
  id: string
  month?: string
  tx: Tx[]
}

export type AccountKind = 'cash' | 'saving' | 'invest' | 'pension' | 'debt'

export interface Account {
  id: string
  name: string
  kind: AccountKind
  balance: number
  note?: string
  updated?: string
}

export interface Snapshot {
  id: string // YYYY-MM
  month?: string
  net: number
  assets?: number
  debts?: number
  byKind?: Partial<Record<AccountKind, number>>
  at?: string
}

export interface Goal {
  id: string
  name: string
  target: number
  saved: number
  deadline?: string // YYYY-MM
  note?: string
}

export interface Holding {
  id: string
  ticker: string
  name?: string
  shares: number
  cost: number
  price: number
  currency?: string
  updated?: string
}

export interface Budget {
  income?: number
  cats: Record<string, number>
}

export interface Report {
  id: string
  month?: string
  body: string
  at?: string
}

/** Recurring rule: posts a transaction on `day` of every month from `start`. */
export interface Rule {
  id: string
  name: string
  type: TxType
  cat: string
  amount: number
  day: number // 1-28
  start: string // YYYY-MM
  end?: string // YYYY-MM, inclusive
  active: boolean
}

/** Merchant → category rule, applied to imported transactions. */
export interface MerchantRule {
  id: string
  match: string // case-insensitive substring of note
  cat: string
}

export type ListingStatus = 'watching' | 'booked' | 'viewed' | 'offer' | 'dropped'

/** A viewing (看房) with a personal scorecard, 1–5 per criterion. */
export interface Viewing {
  id: string
  date: string // YYYY-MM-DD
  scores: Record<string, number>
  pros?: string
  cons?: string
  verdict?: string
}

/** A property the user is watching. */
export interface Listing {
  id: string
  address: string
  area?: string
  price: number
  priceHistory?: { date: string; price: number }[]
  beds?: number
  baths?: number
  type?: string // semi-d, terraced, detached, apartment, duplex
  ber?: string
  sqm?: number
  url?: string
  newBuild?: boolean
  status: ListingStatus
  lat?: number
  lng?: number
  note?: string
  viewings?: Viewing[]
  added?: string
}

/** A new-homes development being tracked. */
export interface Development {
  id: string
  name: string
  developer?: string
  area?: string
  priceFrom?: number
  priceTo?: number
  homeTypes?: string
  launch?: string // YYYY-MM, expected or actual
  status: 'rumoured' | 'planning' | 'launching' | 'selling' | 'soldout'
  htb?: boolean // Help to Buy eligible (verify)
  url?: string
  lat?: number
  lng?: number
  note?: string
}

export interface BookData {
  months: Record<string, Tx[]>
  accounts: Account[]
  snaps: Snapshot[]
  goals: Goal[]
  holdings: Holding[]
  budget: Budget
  reports: Report[]
  rules: Rule[]
  merchants: MerchantRule[]
  listings: Listing[]
  developments: Development[]
}

export const emptyBook = (): BookData => ({
  months: {}, accounts: [], snaps: [], goals: [], holdings: [],
  budget: { cats: {} }, reports: [], rules: [], merchants: [], listings: [], developments: [],
})
