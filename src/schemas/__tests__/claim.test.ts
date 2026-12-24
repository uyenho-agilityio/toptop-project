import { describe, expect, it } from 'vitest';
import {
  claimListSearchSchema,
  claimMarkInputSchema,
  claimWindowInputSchema,
} from '../claim';

// The URL params of the claim list (T-143, spec Q-CLM-8). A bad value falls back to its
// default, never an error page. The Admin's inputs are checked before any write.

describe('claimListSearchSchema', () => {
  it('should default to Needs your action, All kinds, All payments, page 1 of 20', () => {
    expect(claimListSearchSchema.parse({})).toEqual({
      tab: 'needs_action',
      kind: 'all',
      payment: 'all',
      platform: undefined,
      q: '',
      page: 1,
      pageSize: 20,
    });
  });

  it('should keep a valid tab, kind, payment and page size', () => {
    expect(
      claimListSearchSchema.parse({
        tab: 'claimed',
        kind: 'failed_delivery',
        payment: 'cod',
        pageSize: '50',
      }),
    ).toMatchObject({
      tab: 'claimed',
      kind: 'failed_delivery',
      payment: 'cod',
      pageSize: 50,
    });
  });

  it('should fall back to the default for an unknown tab or page size', () => {
    expect(
      claimListSearchSchema.parse({ tab: 'other', pageSize: '7' }),
    ).toMatchObject({ tab: 'needs_action', pageSize: 20 });
  });
});

describe('claimMarkInputSchema', () => {
  it('should accept a claimed flag with an optional note', () => {
    expect(
      claimMarkInputSchema.parse({ claimed: true, note: 'Filed in chat' }),
    ).toEqual({ claimed: true, note: 'Filed in chat' });
  });

  it('should refuse a note longer than 500 characters', () => {
    expect(
      claimMarkInputSchema.safeParse({ claimed: true, note: 'x'.repeat(501) })
        .success,
    ).toBe(false);
  });
});

describe('claimWindowInputSchema', () => {
  it('should accept a platform and a whole number of hours from 1 to 720', () => {
    expect(
      claimWindowInputSchema.parse({ platform: 'shopee', hours: 24 }),
    ).toEqual({ platform: 'shopee', hours: 24 });
  });

  it('should refuse an unknown platform or hours out of range', () => {
    expect(
      claimWindowInputSchema.safeParse({ platform: 'lazada', hours: 24 })
        .success,
    ).toBe(false);
    expect(
      claimWindowInputSchema.safeParse({ platform: 'shopee', hours: 0 })
        .success,
    ).toBe(false);
    expect(
      claimWindowInputSchema.safeParse({ platform: 'shopee', hours: 24.5 })
        .success,
    ).toBe(false);
  });
});
