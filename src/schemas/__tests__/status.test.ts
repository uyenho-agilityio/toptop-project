import { describe, expect, it } from 'vitest';
import { statusChangeInputSchema } from '../status';

describe('statusChangeInputSchema', () => {
  it('should accept active as the status to unlock or activate', () => {
    expect(
      statusChangeInputSchema.safeParse({ status: 'active' }).success,
    ).toBe(true);
  });

  it('should accept suspended as the status to lock or deactivate', () => {
    expect(
      statusChangeInputSchema.safeParse({ status: 'suspended' }).success,
    ).toBe(true);
  });

  it('should reject any other status', () => {
    expect(
      statusChangeInputSchema.safeParse({ status: 'inactive' }).success,
    ).toBe(false);
  });

  it('should reject a body without a status', () => {
    expect(statusChangeInputSchema.safeParse({}).success).toBe(false);
  });
});
