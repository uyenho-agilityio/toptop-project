import { describe, expect, it } from 'vitest';
import { appDate, expiryStatus, sellableQuantity } from '../expiry-status';

const TODAY = '2026-12-11';

describe('expiryStatus', () => {
  it('should report a lot that expired before today as expired', () => {
    expect(expiryStatus('2026-12-10', TODAY, 30)).toBe('expired');
  });

  it('should report a lot expiring today as expiring, not expired', () => {
    expect(expiryStatus(TODAY, TODAY, 30)).toBe('expiring');
  });

  it('should report a lot expiring within the warning days as expiring', () => {
    expect(expiryStatus('2027-01-10', TODAY, 30)).toBe('expiring');
  });

  it('should report a lot expiring after the warning days as ok', () => {
    expect(expiryStatus('2027-01-11', TODAY, 30)).toBe('ok');
  });

  it('should respect a warning window set by the Admin', () => {
    expect(expiryStatus('2027-01-11', TODAY, 60)).toBe('expiring');
  });
});

describe('sellableQuantity', () => {
  it('should leave out the balance of expired lots', () => {
    expect(sellableQuantity(12, 5)).toBe(7);
  });

  it('should never go below zero', () => {
    expect(sellableQuantity(3, 8)).toBe(0);
  });
});

describe('appDate', () => {
  it('should give the date in the app calendar, not in UTC', () => {
    // 18:00 UTC on 10 December is 01:00 on 11 December in Vietnam (UTC+7).
    expect(appDate(new Date('2026-12-10T18:00:00Z'))).toBe('2026-12-11');
  });
});
