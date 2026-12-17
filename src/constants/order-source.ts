// Where an order came from (T-55, spec m4-sales.md Q-SAL-10): ads, affiliate or organic.
// A hand-entered order has no source and shows "Không rõ" (the UI shows it as unknown).
export const ORDER_SOURCES = ['ads', 'affiliate', 'organic'] as const;

export type OrderSource = (typeof ORDER_SOURCES)[number];
