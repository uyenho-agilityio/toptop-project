import { describe, expect, it } from 'vitest';
import { estimateOf, estimateSourceOf } from '../unit-cost-estimate';

// The estimated unit cost of an item with no receipt yet (T-157, spec m3-suppliers P-VAL-5 and
// P-VAL-6). A single listing costs its listing price. A combo listing costs its price divided by
// N, rounded to whole VND. Expected figures are worked out by hand.

describe('estimateOf', () => {
  it('should use the listing price as the unit cost when the listing is not a combo', () => {
    expect(estimateOf(250_000, null)).toBe(250_000);
  });

  it('should divide the combo listing price by N', () => {
    expect(estimateOf(300_000, 3)).toBe(100_000);
  });

  it('should round the divided combo price to whole VND', () => {
    // 250 001 / 2 = 125 000.5, which rounds up to 125 001.
    expect(estimateOf(250_001, 2)).toBe(125_001);
  });
});

describe('estimateSourceOf', () => {
  it('should label a single listing "listing_price"', () => {
    expect(estimateSourceOf(null)).toBe('listing_price');
  });

  it('should label a combo "listing_price_divided"', () => {
    expect(estimateSourceOf(2)).toBe('listing_price_divided');
  });
});
