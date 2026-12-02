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
}

export const emptyBook = (): BookData => ({
  months: {}, accounts: [], snaps: [], goals: [], holdings: [],
  budget: { cats: {} }, reports: [], rules: [], merchants: [],
})
