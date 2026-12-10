import { describe, expect, it } from 'vitest';
import { lotInputSchema } from '../lot';

const lot = {
  lotCode: 'LOT-A1',
  expiresOn: '2027-06-30',
  manufacturedOn: '2026-12-01',
  quantity: 10,
};

describe('lotInputSchema', () => {
  it('should accept a lot with a code, an expiry date, a manufacturing date and a quantity', () => {
    expect(lotInputSchema.parse(lot)).toEqual(lot);
  });

  it('should accept a lot without a code, since a code is generated when it is empty', () => {
    const { lotCode: _lotCode, ...withoutCode } = lot;
    expect(lotInputSchema.safeParse(withoutCode).success).toBe(true);
  });

  it('should accept a lot without a manufacturing date', () => {
    const { manufacturedOn: _manufacturedOn, ...withoutManufacturing } = lot;
    expect(lotInputSchema.safeParse(withoutManufacturing).success).toBe(true);
  });

  it('should refuse a lot without an expiry date', () => {
    const { expiresOn: _expiresOn, ...withoutExpiry } = lot;
    expect(lotInputSchema.safeParse(withoutExpiry).success).toBe(false);
  });

  it('should refuse a manufacturing date later than the expiry date', () => {
    expect(
      lotInputSchema.safeParse({ ...lot, manufacturedOn: '2027-07-01' })
        .success,
    ).toBe(false);
  });

  it('should accept a manufacturing date on the same day as the expiry date', () => {
    expect(
      lotInputSchema.safeParse({ ...lot, manufacturedOn: lot.expiresOn })
        .success,
    ).toBe(true);
  });

  it('should refuse a quantity that is zero, negative or not a whole number', () => {
    expect(lotInputSchema.safeParse({ ...lot, quantity: 0 }).success).toBe(
      false,
    );
    expect(lotInputSchema.safeParse({ ...lot, quantity: -3 }).success).toBe(
      false,
    );
    expect(lotInputSchema.safeParse({ ...lot, quantity: 1.5 }).success).toBe(
      false,
    );
  });
});
