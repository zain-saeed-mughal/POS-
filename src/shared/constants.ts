export const EXPENSE_CATEGORIES = ['Rent', 'Electricity', 'Salary', 'Tea/Food', 'Transport', 'Other'] as const
export const DEFAULT_PRICES = [100, 150, 199, 250, 299, 399, 499]
export const AUDIT_ACTIONS = [
  'login', 'logout', 'lock', 'shift_open', 'shift_close', 'discount', 'sale_void', 'return', 'held_discard', 'stock_adjust', 'purchase',
  'price_change', 'tier_add', 'tier_edit', 'tier_delete', 'user_add', 'user_edit', 'pin_reset', 'expense_add', 'expense_delete',
  'settings_change', 'setup', 'restore'
] as const
