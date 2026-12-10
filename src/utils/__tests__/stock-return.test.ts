import { describe, expect, it } from 'vitest';
import { isWaitingTooLong } from '../stock-return';

// A return is highlighted when it has waited more than 7 days (spec m3-inventory P-STK-2).
const DAY_MS = 24 * 60 * 60 * 1000;
const created = new Date('2026-12-01T00:00:00.000Z');

describe('isWaitingTooLong', () => {
  it('should not highlight a return waiting exactly 7 days', () => {
    expect(
      isWaitingTooLong(created, new Date(created.getTime() + 7 * DAY_MS)),
    ).toBe(false);
  });

  it('should highlight a return waiting 7 days and 1 millisecond', () => {
    expect(
      isWaitingTooLong(created, new Date(created.getTime() + 7 * DAY_MS + 1)),
    ).toBe(true);
  });
});
