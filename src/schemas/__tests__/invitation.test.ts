import { describe, expect, it } from 'vitest';
import { invitationInputSchema } from '../invitation';

describe('invitationInputSchema', () => {
  it('should accept an email and return it trimmed and lowercase', () => {
    expect(
      invitationInputSchema.parse({ email: '  Minh.Tran@Example.com ' }),
    ).toEqual({ email: 'minh.tran@example.com' });
  });

  it('should reject an empty email', () => {
    expect(invitationInputSchema.safeParse({ email: '   ' }).success).toBe(
      false,
    );
  });

  it('should reject a value that is not an email address', () => {
    expect(
      invitationInputSchema.safeParse({ email: 'minh.example.com' }).success,
    ).toBe(false);
  });

  it('should reject a request with no email field', () => {
    expect(invitationInputSchema.safeParse({}).success).toBe(false);
  });
});
