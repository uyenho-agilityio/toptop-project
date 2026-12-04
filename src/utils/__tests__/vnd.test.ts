import { describe, expect, it } from 'vitest';
import { parseVnd } from '../vnd';

// Money in whole VND (spec Q-IMP-7, Q-ENG-7): the separators and the ₫ or VND
// marks a seller types or a file holds are read the same way.
describe('parseVnd', () => {
  it('should read plain digits', () => {
    expect(parseVnd('1234567')).toBe(1234567);
  });

  it('should read dot and comma thousands separators', () => {
    expect(parseVnd('1.234.567')).toBe(1234567);
    expect(parseVnd('1,234,567')).toBe(1234567);
  });

  it('should read a ₫ or VND mark before or after the number', () => {
    expect(parseVnd('1.234.567 ₫')).toBe(1234567);
    expect(parseVnd('₫1.234.567')).toBe(1234567);
    expect(parseVnd('VND 1,234,567')).toBe(1234567);
    expect(parseVnd('1234567VND')).toBe(1234567);
  });

  it('should accept zero as a value', () => {
    expect(parseVnd('0')).toBe(0);
  });

  it('should accept a fractional part of only zeros', () => {
    expect(parseVnd('1234.00')).toBe(1234);
    expect(parseVnd('1234,00')).toBe(1234);
  });

  it('should read a leading minus sign, for signed amounts', () => {
    expect(parseVnd('-1.234')).toBe(-1234);
  });

  it('should refuse a fractional part other than zeros', () => {
    expect(parseVnd('12.5')).toBeNull();
    expect(parseVnd('1234.50')).toBeNull();
  });

  it('should refuse groups of the wrong size', () => {
    expect(parseVnd('1.2345')).toBeNull();
    expect(parseVnd('1234.567')).toBeNull();
  });

  it('should refuse empty text, letters and numbers beyond the safe range', () => {
    expect(parseVnd('')).toBeNull();
    expect(parseVnd('abc')).toBeNull();
    expect(parseVnd('9999999999999999999')).toBeNull();
  });
});
