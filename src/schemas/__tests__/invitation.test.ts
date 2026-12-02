import { describe, expect, it } from 'vitest';
import { invitationAcceptSchema, invitationInputSchema } from '../invitation';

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

describe('invitationAcceptSchema', () => {
  it('should accept a base64url token', () => {
    expect(invitationAcceptSchema.parse({ token: 'abc_DEF-123' })).toEqual({
      token: 'abc_DEF-123',
    });
  });

  it('should reject an empty token', () => {
    expect(invitationAcceptSchema.safeParse({ token: '' }).success).toBe(false);
  });

  it('should reject a token with characters outside base64url', () => {
    expect(
      invitationAcceptSchema.safeParse({ token: 'abc/def+ghi' }).success,
    ).toBe(false);
  });

  it('should reject a token longer than 128 characters', () => {
    expect(
      invitationAcceptSchema.safeParse({ token: 'a'.repeat(129) }).success,
    ).toBe(false);
  });
});
