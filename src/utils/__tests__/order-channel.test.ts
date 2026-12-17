import { describe, expect, it } from 'vitest';
import { orderChannelOf } from '../order-channel';

// The order channel (T-55, design.md "Source rule 2026-12-17"): the file's Order Channel
// names the channel of an order. "Product cards" and "LIVE" are known; any other value, or
// a blank one, is not known (null). Fake data only.
describe('orderChannelOf', () => {
  it('should return product_cards for the value Product cards', () => {
    expect(orderChannelOf('Product cards')).toBe('product_cards');
  });

  it('should return live for the value LIVE, ignoring case and spaces', () => {
    expect(orderChannelOf(' live ')).toBe('live');
    expect(orderChannelOf('LIVE')).toBe('live');
  });

  it('should return null for a value that is not known', () => {
    expect(orderChannelOf('Video')).toBeNull();
  });

  it('should return null for a blank or missing value', () => {
    expect(orderChannelOf('   ')).toBeNull();
    expect(orderChannelOf(null)).toBeNull();
  });
});
