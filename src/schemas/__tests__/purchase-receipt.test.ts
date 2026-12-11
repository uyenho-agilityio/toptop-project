import { describe, expect, it } from 'vitest';
import { receiveRecordInputSchema } from '../purchase-receipt';

const LINE_ID = '3f2b1c4e-9a7d-4e8f-8b1a-2c3d4e5f6a7b';

describe('receiveRecordInputSchema', () => {
  it('should accept a whole received quantity of 0 or more', () => {
    const parsed = receiveRecordInputSchema.safeParse({
      lines: [{ lineId: LINE_ID, receivedQuantity: 0 }],
    });
    expect(parsed.success).toBe(true);
  });

  it('should refuse a fractional or negative received quantity', () => {
    const fraction = receiveRecordInputSchema.safeParse({
      lines: [{ lineId: LINE_ID, receivedQuantity: 1.5 }],
    });
    const negative = receiveRecordInputSchema.safeParse({
      lines: [{ lineId: LINE_ID, receivedQuantity: -1 }],
    });
    expect(fraction.success).toBe(false);
    expect(negative.success).toBe(false);
  });

  it('should accept a lot with its expiry date and an empty lot code', () => {
    const parsed = receiveRecordInputSchema.safeParse({
      lines: [
        {
          lineId: LINE_ID,
          receivedQuantity: 10,
          lotCode: '',
          expiryDate: '2027-06-30',
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });

  it('should refuse an expiry date that is not a calendar date', () => {
    const parsed = receiveRecordInputSchema.safeParse({
      lines: [
        {
          lineId: LINE_ID,
          receivedQuantity: 10,
          lotCode: 'LOT-A',
          expiryDate: '30/06/2027',
        },
      ],
    });
    expect(parsed.success).toBe(false);
  });

  it('should refuse a line id that is not a uuid', () => {
    const parsed = receiveRecordInputSchema.safeParse({
      lines: [{ lineId: 'line-1', receivedQuantity: 1 }],
    });
    expect(parsed.success).toBe(false);
  });
});
