import { describe, expect, it } from 'vitest';
import { moduleAccessInputSchema } from '../module-access';

describe('moduleAccessInputSchema', () => {
  it('should accept a known module with View or No Access', () => {
    expect(
      moduleAccessInputSchema.parse({ module: 'sales', level: 'view' }),
    ).toEqual({ module: 'sales', level: 'view' });
    expect(
      moduleAccessInputSchema.safeParse({ module: 'sales', level: 'none' })
        .success,
    ).toBe(true);
  });

  it('should reject a module that does not exist', () => {
    expect(
      moduleAccessInputSchema.safeParse({ module: 'payroll', level: 'view' })
        .success,
    ).toBe(false);
  });

  it('should reject a level other than View or No Access', () => {
    expect(
      moduleAccessInputSchema.safeParse({ module: 'sales', level: 'edit' })
        .success,
    ).toBe(false);
  });

  it('should reject a request with no module or no level', () => {
    expect(moduleAccessInputSchema.safeParse({ level: 'view' }).success).toBe(
      false,
    );
    expect(moduleAccessInputSchema.safeParse({ module: 'sales' }).success).toBe(
      false,
    );
  });
});
