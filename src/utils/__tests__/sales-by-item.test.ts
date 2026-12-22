import { describe, expect, it } from 'vitest';
import { groupLinesByItem } from '../sales-by-item';

// Hand-worked examples (spec m4-sales.md, Q-SAL-4; design-t50.md round 5).
// A platform SKU is linked to inventory items through its listing. An order line
// counts units of each item: line quantity × component quantity.

describe('groupLinesByItem', () => {
  it('should count the line quantity for a single linked item', () => {
    const rows = groupLinesByItem(
      [{ lineId: 'l1', platformSku: 'P-1', quantity: 2 }],
      [
        {
          platformSku: 'P-1',
          linked: true,
          components: [{ itemId: 'A', itemName: 'Ao', quantity: 1 }],
        },
      ],
    );

    expect(rows).toEqual([
      {
        itemId: 'A',
        itemName: 'Ao',
        units: 2,
        lineIds: ['l1'],
      },
    ]);
  });

  it('should put a line with no linked listing into the unlinked row', () => {
    const rows = groupLinesByItem(
      [{ lineId: 'l2', platformSku: 'P-9', quantity: 3 }],
      [],
    );

    expect(rows).toEqual([
      {
        itemId: null,
        itemName: 'Chưa liên kết',
        units: 3,
        lineIds: ['l2'],
      },
    ]);
  });

  it('should count each component of a combo at line quantity times its quantity', () => {
    const rows = groupLinesByItem(
      [{ lineId: 'l3', platformSku: 'C-2', quantity: 2 }],
      [
        {
          platformSku: 'C-2',
          linked: true,
          components: [
            { itemId: 'A', itemName: 'Ao', quantity: 1 },
            { itemId: 'B', itemName: 'Quan', quantity: 3 },
          ],
        },
      ],
    );

    expect(rows).toEqual([
      { itemId: 'A', itemName: 'Ao', units: 2, lineIds: ['l3'] },
      { itemId: 'B', itemName: 'Quan', units: 6, lineIds: ['l3'] },
    ]);
  });
});
