import { describe, expect, it } from 'vitest';
import { planOrderStock } from '../order-stock-plan';

// The stock an imported order line moves (spec m3-inventory, Q-STK-3, Q-STK-5; design Q4).
// Each listing component is one SKU with its quantity per platform unit. `postedUnits` is
// the net number of units already deducted for this line and SKU.
const one = (input: {
  previousStatus: string | null;
  status: string;
  quantity: number;
  returnedQuantity?: number;
  componentQuantity?: number;
  postedUnits?: number;
}) =>
  planOrderStock({
    previousStatus: input.previousStatus,
    status: input.status,
    quantity: input.quantity,
    returnedQuantity: input.returnedQuantity ?? 0,
    components: [
      {
        skuId: 'sku-a',
        quantity: input.componentQuantity ?? 2,
        postedUnits: input.postedUnits ?? 0,
      },
    ],
  });

describe('planOrderStock', () => {
  it('should deduct a new active order: 3 × 2 units gives a sale of -6', () => {
    expect(
      one({ previousStatus: null, status: 'to_ship', quantity: 3 }),
    ).toEqual([{ skuId: 'sku-a', sale: -6, cancelRestock: 0, waiting: 0 }]);
  });

  it('should post only the difference when a quantity rises on re-import: 5 × 2 with 6 posted gives -4', () => {
    expect(
      one({
        previousStatus: 'to_ship',
        status: 'to_ship',
        quantity: 5,
        postedUnits: 6,
      }),
    ).toEqual([{ skuId: 'sku-a', sale: -4, cancelRestock: 0, waiting: 0 }]);
  });

  it('should post nothing when a re-import changes nothing', () => {
    expect(
      one({
        previousStatus: 'shipping',
        status: 'shipping',
        quantity: 3,
        postedUnits: 6,
      }),
    ).toEqual([{ skuId: 'sku-a', sale: 0, cancelRestock: 0, waiting: 0 }]);
  });

  it('should add back the 6 posted units when cancelled before shipment', () => {
    expect(
      one({
        previousStatus: 'to_ship',
        status: 'cancelled',
        quantity: 3,
        postedUnits: 6,
      }),
    ).toEqual([{ skuId: 'sku-a', sale: 0, cancelRestock: 6, waiting: 0 }]);
  });

  it('should send the whole 6 units to the waiting list when cancelled after shipment', () => {
    expect(
      one({
        previousStatus: 'completed',
        status: 'cancelled',
        quantity: 3,
        postedUnits: 6,
      }),
    ).toEqual([{ skuId: 'sku-a', sale: 0, cancelRestock: 0, waiting: 6 }]);
  });

  it('should send only the returned 1 × 2 = 2 units to the waiting list on a partial return', () => {
    expect(
      one({
        previousStatus: 'completed',
        status: 'completed',
        quantity: 3,
        returnedQuantity: 1,
        postedUnits: 6,
      }),
    ).toEqual([{ skuId: 'sku-a', sale: 0, cancelRestock: 0, waiting: 2 }]);
  });

  it('should send the returned 2 units to the waiting list when the order is returned', () => {
    expect(
      one({
        previousStatus: 'completed',
        status: 'returned',
        quantity: 3,
        returnedQuantity: 2,
        componentQuantity: 1,
        postedUnits: 3,
      }),
    ).toEqual([{ skuId: 'sku-a', sale: 0, cancelRestock: 0, waiting: 2 }]);
  });

  it('should move nothing for an order that arrives already cancelled', () => {
    expect(
      one({ previousStatus: null, status: 'cancelled', quantity: 3 }),
    ).toEqual([{ skuId: 'sku-a', sale: 0, cancelRestock: 0, waiting: 0 }]);
  });

  it('should deduct and send to the waiting list a new order that arrives already returned', () => {
    expect(
      one({ previousStatus: null, status: 'returned', quantity: 3 }),
    ).toEqual([{ skuId: 'sku-a', sale: -6, cancelRestock: 0, waiting: 6 }]);
  });
});
