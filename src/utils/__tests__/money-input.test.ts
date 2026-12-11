import { describe, expect, it } from 'vitest';
import { groupMoneyInput, moneyInputDigits } from '../money-input';

describe('money input', () => {
  it('should keep only the digits typed into a money field', () => {
    expect(moneyInputDigits('440.000')).toBe('440000');
    expect(moneyInputDigits('12a3')).toBe('123');
    expect(moneyInputDigits('')).toBe('');
  });

  it('should group the digits with the dot in Vietnamese', () => {
    expect(groupMoneyInput('440000', 'vi')).toBe('440.000');
    expect(groupMoneyInput('1234567', 'vi')).toBe('1.234.567');
  });

  it('should group the digits with the comma in English', () => {
    expect(groupMoneyInput('440000', 'en')).toBe('440,000');
  });

  it('should regroup a value that already has separators', () => {
    expect(groupMoneyInput('1.234.567', 'vi')).toBe('1.234.567');
    expect(groupMoneyInput('12', 'vi')).toBe('12');
    expect(groupMoneyInput('', 'vi')).toBe('');
  });
});
