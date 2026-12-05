import { describe, expect, it } from 'vitest';
import { parseQuantity } from '../quantity';

// A quantity is a whole number above 0 (spec Q-IMP-7). A file cell may hold text or
// a number, so both are read.
describe('parseQuantity', () => {
  it('should read a whole number from text, with spaces around it', () => {
    expect(parseQuantity('2')).toBe(2);
    expect(parseQuantity(' 12 ')).toBe(12);
  });

  it('should read a whole number cell', () => {
    expect(parseQuantity(3)).toBe(3);
  });

  it('should refuse zero and negative numbers', () => {
    expect(parseQuantity('0')).toBeNull();
    expect(parseQuantity(0)).toBeNull();
    expect(parseQuantity('-1')).toBeNull();
    expect(parseQuantity(-1)).toBeNull();
  });

  it('should refuse fractions and text that is not a number', () => {
    expect(parseQuantity('1.5')).toBeNull();
    expect(parseQuantity(1.5)).toBeNull();
    expect(parseQuantity('1.000')).toBeNull();
    expect(parseQuantity('')).toBeNull();
    expect(parseQuantity('two')).toBeNull();
  });

  it('should refuse a number beyond the safe integer range', () => {
    expect(parseQuantity('9999999999999999999')).toBeNull();
    expect(parseQuantity(Number.MAX_SAFE_INTEGER + 1)).toBeNull();
  });
});
