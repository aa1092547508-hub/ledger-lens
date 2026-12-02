import type { AccountKind } from './types'

export const EXPENSE_CATS = [
  '房租/房贷', '水电网', '食品杂货', '外出就餐', '交通通勤', '汽车/学车', '保险', '订阅',
  '购物', '娱乐', '旅行', '医疗', '给家里', '其他支出',
] as const
export const INCOME_CATS = ['工资', '奖金', '投资收益', '其他收入'] as const

/** Not counted as income or expense. */
export const TRANSFER = '转账'
/** Imported but not yet categorised. */
export const UNCATEGORISED = '未分类'

export const KIND_LABEL: Record<AccountKind, string> = {
  cash: '现金/活期', saving: '储蓄', invest: '投资', pension: '养老金', debt: '负债',
}
export const KIND_ORDER: AccountKind[] = ['cash', 'saving', 'invest', 'pension', 'debt']
