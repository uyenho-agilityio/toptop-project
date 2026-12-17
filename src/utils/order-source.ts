import type { OrderSource } from '@/constants';

// The source of an order (T-55, design.md "Source rule 2026-12-17"): every order from the
// order file is organic. A hand-entered order has no source and shows "Không rõ". Affiliate
// comes from a separate affiliate file (a later ticket), and ads is never set from a file.
export const orderSource = (isManual: boolean): OrderSource | null =>
  isManual ? null : 'organic';
