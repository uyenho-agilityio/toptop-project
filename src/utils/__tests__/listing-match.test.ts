import { describe, expect, it } from 'vitest';
import { findAutoLinkItemId } from '../listing-match';

// P-CAT-1: an automatic link only when the seller's code matches exactly one item and
// the same code appears on exactly one platform product.

const ITEMS = [
  { id: 'item-1', code: 'AO-01' },
  { id: 'item-2', code: 'AO-02' },
];

describe('findAutoLinkItemId', () => {
  it('should return the one item whose code matches a single platform product', () => {
    expect(findAutoLinkItemId('AO-01', ITEMS, ['AO-01'])).toBe('item-1');
  });

  it('should return no item when two platform products share the code', () => {
    expect(findAutoLinkItemId('AO-01', ITEMS, ['AO-01', 'AO-01'])).toBeNull();
  });
});
