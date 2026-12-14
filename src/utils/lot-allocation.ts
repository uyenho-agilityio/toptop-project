// Picks the lots a quantity leaves from, soonest expiry first (T-68, spec Q-TRK-3). A lot that
// has already expired (expiry before today) or holds nothing is never picked. Ties on expiry
// go by lot code. The part no unexpired lot covers is returned as a shortfall, so the caller
// can record it without a lot and show a warning.

export type LotBalance = {
  id: string;
  lotCode: string;
  expiresOn: string;
  balance: number;
};

export type LotAllocation = { lotId: string; quantity: number };

export type LotAllocationPlan = {
  allocations: LotAllocation[];
  shortfall: number;
};

const byExpiryThenCode = (a: LotBalance, b: LotBalance) =>
  a.expiresOn === b.expiresOn
    ? a.lotCode.localeCompare(b.lotCode)
    : a.expiresOn.localeCompare(b.expiresOn);

export const planLotAllocation = (
  lots: LotBalance[],
  quantity: number,
  today: string,
): LotAllocationPlan => {
  const usable = lots
    .filter(lot => lot.balance > 0 && lot.expiresOn >= today)
    .sort(byExpiryThenCode);

  const allocations: LotAllocation[] = [];
  let left = quantity;
  for (const lot of usable) {
    if (left <= 0) break;
    const taken = Math.min(lot.balance, left);
    allocations.push({ lotId: lot.id, quantity: taken });
    left -= taken;
  }

  return { allocations, shortfall: Math.max(0, left) };
};
