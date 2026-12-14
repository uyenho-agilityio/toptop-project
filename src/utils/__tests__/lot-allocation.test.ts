import { describe, expect, it } from 'vitest';
import { planLotAllocation } from '../lot-allocation';

const TODAY = '2026-12-11';

const lots = [
  { id: 'late', lotCode: 'LOT-B', expiresOn: '2027-03-01', balance: 10 },
  { id: 'soon', lotCode: 'LOT-A', expiresOn: '2026-12-20', balance: 4 },
  { id: 'same-day', lotCode: 'LOT-C', expiresOn: '2026-12-20', balance: 3 },
  { id: 'expired', lotCode: 'LOT-E', expiresOn: '2026-12-10', balance: 9 },
  { id: 'empty', lotCode: 'LOT-Z', expiresOn: '2026-12-15', balance: 0 },
];

describe('planLotAllocation', () => {
  it('should take from the lot that expires soonest first', () => {
    const plan = planLotAllocation(lots, 4, TODAY);

    expect(plan.allocations).toEqual([{ lotId: 'soon', quantity: 4 }]);
    expect(plan.shortfall).toBe(0);
  });

  it('should spill into the next lot in expiry order, then by lot code', () => {
    const plan = planLotAllocation(lots, 9, TODAY);

    expect(plan.allocations).toEqual([
      { lotId: 'soon', quantity: 4 },
      { lotId: 'same-day', quantity: 3 },
      { lotId: 'late', quantity: 2 },
    ]);
    expect(plan.shortfall).toBe(0);
  });

  it('should skip lots that have already expired', () => {
    const plan = planLotAllocation(lots, 12, TODAY);

    expect(plan.allocations.map(line => line.lotId)).not.toContain('expired');
  });

  it('should skip lots with no balance', () => {
    const plan = planLotAllocation(lots, 12, TODAY);

    expect(plan.allocations.map(line => line.lotId)).not.toContain('empty');
  });

  it('should report the part that no unexpired lot covers as a shortfall', () => {
    const plan = planLotAllocation(lots, 20, TODAY);

    expect(plan.allocations.reduce((sum, line) => sum + line.quantity, 0)).toBe(
      17,
    );
    expect(plan.shortfall).toBe(3);
  });

  it('should return no allocations for a zero quantity', () => {
    expect(planLotAllocation(lots, 0, TODAY)).toEqual({
      allocations: [],
      shortfall: 0,
    });
  });

  it('should not mutate the lots it receives', () => {
    const copy = lots.map(lot => ({ ...lot }));

    planLotAllocation(lots, 5, TODAY);

    expect(lots).toEqual(copy);
  });
});
