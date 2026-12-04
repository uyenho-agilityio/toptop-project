import { describe, expect, it } from 'vitest';
import {
  authorizationCallbackSchema,
  chooseShopInputSchema,
} from '../connection';

// A state is 32 random bytes in base64url: 43 characters.
const STATE = 'a'.repeat(43);

describe('authorizationCallbackSchema', () => {
  it('should accept a state with a code', () => {
    expect(
      authorizationCallbackSchema.safeParse({ state: STATE, code: 'abc' })
        .success,
    ).toBe(true);
  });

  it('should accept a state with an error and no code (the Admin denied it)', () => {
    expect(
      authorizationCallbackSchema.safeParse({
        state: STATE,
        error: 'access_denied',
      }).success,
    ).toBe(true);
  });

  it('should reject a callback with no state', () => {
    expect(authorizationCallbackSchema.safeParse({ code: 'abc' }).success).toBe(
      false,
    );
  });

  it('should reject a state that is too short to be random enough', () => {
    expect(
      authorizationCallbackSchema.safeParse({ state: 'short', code: 'abc' })
        .success,
    ).toBe(false);
  });

  it('should reject a callback with neither a code nor an error', () => {
    expect(
      authorizationCallbackSchema.safeParse({ state: STATE }).success,
    ).toBe(false);
  });

  it('should reject a code longer than 2048 characters', () => {
    expect(
      authorizationCallbackSchema.safeParse({
        state: STATE,
        code: 'c'.repeat(2049),
      }).success,
    ).toBe(false);
  });
});

describe('chooseShopInputSchema', () => {
  it('should accept the id of one platform shop', () => {
    expect(
      chooseShopInputSchema.safeParse({ externalShopId: '7494123456' }).success,
    ).toBe(true);
  });

  it('should reject an empty platform shop id', () => {
    expect(
      chooseShopInputSchema.safeParse({ externalShopId: ' ' }).success,
    ).toBe(false);
  });

  it('should reject any extra field, such as a platform or a token', () => {
    expect(
      chooseShopInputSchema.safeParse({
        externalShopId: '1',
        platform: 'shopee',
      }).success,
    ).toBe(false);
  });
});
