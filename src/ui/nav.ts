import { createContext, useContext } from 'react'
import type { Account, Goal, Holding, Rule, Tx } from '../core/types'

export type Route = 'overview' | 'ledger' | 'assets' | 'goals' | 'home' | 'settings'
export const ROUTES: Route[] = ['overview', 'ledger', 'assets', 'goals', 'home', 'settings']

export type Editing =
  | { kind: 'add'; mode?: 'ai' | 'manual' }
  | { kind: 'tx'; tx: Tx }
  | { kind: 'account'; item?: Account }
  | { kind: 'goal'; item?: Goal }
  | { kind: 'deposit'; item: Goal }
  | { kind: 'holding'; item?: Holding }
  | { kind: 'rule'; item?: Rule }
  | { kind: 'budget' }
  | null

export interface Nav {
  route: Route
  go(r: Route, opts?: { cat?: string; month?: string }): void
  open(e: Editing): void
  ledgerCat: string
  setLedgerCat(c: string): void
  ledgerMonth: string
  setLedgerMonth(m: string): void
}
export const NavCtx = createContext<Nav | null>(null)
export const useNav = () => {
  const n = useContext(NavCtx)
  if (!n) throw new Error('useNav outside provider')
  return n
}
