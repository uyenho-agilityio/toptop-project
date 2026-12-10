// The stock figure on screen (T-72, spec m3-inventory P-STK-1). The ledger may go negative;
// the screen shows 0 and reports the amount sold beyond stock on its own.
export type DisplayedStock = {
  shown: number;
  beyondStock: number;
};

export const displayStock = (ledgerSum: number): DisplayedStock =>
  ledgerSum < 0
    ? { shown: 0, beyondStock: -ledgerSum }
    : { shown: ledgerSum, beyondStock: 0 };
