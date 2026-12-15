import { describe, expect, it } from 'vitest';
import { receiveLineInputSchema } from '../purchase-receipt';

const LINE_ID = '00000000-0000-4000-8000-0000000000c1';

describe('receiveLineInputSchema serials', () => {
  it('should default the serial list to empty when none is sent', () => {
    const parsed = receiveLineInputSchema.parse({
      lineId: LINE_ID,
      receivedQuantity: 2,
    });

    expect(parsed.serials).toEqual([]);
  });

  it('should accept a list of serials for a serial item', () => {
    const parsed = receiveLineInputSchema.parse({
      lineId: LINE_ID,
      receivedQuantity: 2,
      serials: ['SN001', 'SN002'],
    });

    expect(parsed.serials).toEqual(['SN001', 'SN002']);
  });

  it('should refuse a serial longer than 40 characters', () => {
    const result = receiveLineInputSchema.safeParse({
      lineId: LINE_ID,
      receivedQuantity: 1,
      serials: ['S'.repeat(41)],
    });

    expect(result.success).toBe(false);
  });

  it('should refuse more serials than one range may hold', () => {
    const result = receiveLineInputSchema.safeParse({
      lineId: LINE_ID,
      receivedQuantity: 1001,
      serials: Array.from({ length: 1001 }, (_, index) => `S${index}`),
    });

    expect(result.success).toBe(false);
  });
});
