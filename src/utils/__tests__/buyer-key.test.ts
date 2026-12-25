import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buyerKeyOf } from '../buyer-key';

// Expected keys are computed with Node's crypto.createHmac, independent of the code under test
// (T-149, spec m4-customers Q-CUS-1). The HMAC input is JSON.stringify([businessId, platform, username]).

const SECRET = 'test-secret-for-buyer-key-at-least-32-chars';

const expectedKey = (
  businessId: string,
  platform: string,
  username: string,
): string =>
  createHmac('sha256', SECRET)
    .update(JSON.stringify([businessId, platform, username]))
    .digest('hex');

describe('buyerKeyOf', () => {
  it('should give the same key for the same username and business', async () => {
    const key = await buyerKeyOf(SECRET, {
      businessId: 'biz-1',
      platform: 'tiktok',
      username: 'buyer_a',
    });
    expect(key).toBe(expectedKey('biz-1', 'tiktok', 'buyer_a'));
  });

  it('should give a different key for another business', async () => {
    const a = await buyerKeyOf(SECRET, {
      businessId: 'biz-1',
      platform: 'tiktok',
      username: 'buyer_a',
    });
    const b = await buyerKeyOf(SECRET, {
      businessId: 'biz-2',
      platform: 'tiktok',
      username: 'buyer_a',
    });
    expect(b).not.toBe(a);
  });

  it('should give a different key for another platform', async () => {
    const a = await buyerKeyOf(SECRET, {
      businessId: 'biz-1',
      platform: 'tiktok',
      username: 'buyer_a',
    });
    const b = await buyerKeyOf(SECRET, {
      businessId: 'biz-1',
      platform: 'shopee',
      username: 'buyer_a',
    });
    expect(b).not.toBe(a);
  });

  it('should trim outer spaces of the username before hashing', async () => {
    const key = await buyerKeyOf(SECRET, {
      businessId: 'biz-1',
      platform: 'tiktok',
      username: '  buyer_a ',
    });
    expect(key).toBe(expectedKey('biz-1', 'tiktok', 'buyer_a'));
  });

  it('should keep the case of the username, so upper and lower case give different keys', async () => {
    const lower = await buyerKeyOf(SECRET, {
      businessId: 'biz-1',
      platform: 'tiktok',
      username: 'buyer_a',
    });
    const upper = await buyerKeyOf(SECRET, {
      businessId: 'biz-1',
      platform: 'tiktok',
      username: 'Buyer_A',
    });
    expect(upper).not.toBe(lower);
  });

  it('should return a 64 character lowercase hex key', async () => {
    const key = await buyerKeyOf(SECRET, {
      businessId: 'biz-1',
      platform: 'tiktok',
      username: 'buyer_a',
    });
    expect(key).toMatch(/^[0-9a-f]{64}$/);
  });

  it('should return null when the username is empty or only spaces', async () => {
    const empty = await buyerKeyOf(SECRET, {
      businessId: 'biz-1',
      platform: 'tiktok',
      username: '',
    });
    const spaces = await buyerKeyOf(SECRET, {
      businessId: 'biz-1',
      platform: 'tiktok',
      username: '   ',
    });
    expect(empty).toBeNull();
    expect(spaces).toBeNull();
  });
});
