// The reorder point formula (T-69, spec m3-inventory Q-ROP-1). It lives in one module so
// it can change per industry later (Q-ROP-3).

export type ReorderMissingInput = 'leadTime';

export type ReorderPointInput = {
  unitsSold: number;
  days: number;
  leadTimeDays: number | null;
  safetyStock: number;
};

export type ReorderPointResult = {
  value: number | null;
  missing: ReorderMissingInput[];
};

// Average units sold per day × lead time in days + safety stock, rounded up to whole
// units. A missing lead time gives no figure, and the missing input is named (Q-ROP-4).
export const computeReorderPoint = (
  input: ReorderPointInput,
): ReorderPointResult => {
  if (input.leadTimeDays === null)
    return { value: null, missing: ['leadTime'] };

  const averagePerDay = input.unitsSold / input.days;
  const value = Math.ceil(
    averagePerDay * input.leadTimeDays + input.safetyStock,
  );
  return { value, missing: [] };
};
