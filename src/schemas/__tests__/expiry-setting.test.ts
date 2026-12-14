import { describe, expect, it } from 'vitest';
import { expirySettingSchema } from '../expiry-setting';

describe('expirySettingSchema', () => {
  it('should accept a warning window of whole days from 1 to 365', () => {
    expect(expirySettingSchema.parse({ warnDays: 30 })).toEqual({
      warnDays: 30,
    });
    expect(expirySettingSchema.safeParse({ warnDays: 1 }).success).toBe(true);
    expect(expirySettingSchema.safeParse({ warnDays: 365 }).success).toBe(true);
  });

  it('should refuse zero, more than 365 days, fractions and text', () => {
    expect(expirySettingSchema.safeParse({ warnDays: 0 }).success).toBe(false);
    expect(expirySettingSchema.safeParse({ warnDays: 366 }).success).toBe(
      false,
    );
    expect(expirySettingSchema.safeParse({ warnDays: 2.5 }).success).toBe(
      false,
    );
    expect(expirySettingSchema.safeParse({ warnDays: '30' }).success).toBe(
      false,
    );
  });
});
