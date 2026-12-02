import { describe, expect, it } from 'vitest';
import { businessInputSchema } from '../business';

describe('businessInputSchema', () => {
  it('should accept a name and an admin email, trimming and lowercasing them', () => {
    expect(
      businessInputSchema.parse({
        name: '  Lan Shop  ',
        adminEmail: '  Lan.Nguyen@Example.com ',
      }),
    ).toEqual({ name: 'Lan Shop', adminEmail: 'lan.nguyen@example.com' });
  });

  it('should reject an empty or blank name', () => {
    expect(
      businessInputSchema.safeParse({
        name: '   ',
        adminEmail: 'lan@example.com',
      }).success,
    ).toBe(false);
  });

  it('should reject a name longer than 100 characters', () => {
    expect(
      businessInputSchema.safeParse({
        name: 'a'.repeat(101),
        adminEmail: 'lan@example.com',
      }).success,
    ).toBe(false);
  });

  it('should reject an admin email that is not an email address', () => {
    expect(
      businessInputSchema.safeParse({
        name: 'Lan Shop',
        adminEmail: 'lan.example.com',
      }).success,
    ).toBe(false);
  });

  it('should reject a request with no name', () => {
    expect(
      businessInputSchema.safeParse({ adminEmail: 'lan@example.com' }).success,
    ).toBe(false);
  });
});
