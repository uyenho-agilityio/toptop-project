import { describe, expect, it } from 'vitest';
import { idReasonOf } from '../import-ids';

// An ID column is read as text (T-147, spec Q-IMP-11). Excel turns a long digit string
// into scientific notation, so that text is refused; any other non-digit text is refused
// as well. A blank cell is not checked here: the required check reports it.
describe('idReasonOf', () => {
  it('should detect scientific notation, with a dot or a decimal comma, in any case', () => {
    expect(idReasonOf('5.77E+17')).toBe('scientificId');
    expect(idReasonOf('5,77E+17')).toBe('scientificId');
    expect(idReasonOf('5.77e17')).toBe('scientificId');
    expect(idReasonOf(' 5.77E+17 ')).toBe('scientificId');
  });

  it('should accept all-digit text, including 18 digits', () => {
    expect(idReasonOf('9000000001')).toBeNull();
    expect(idReasonOf('576460752303423488')).toBeNull();
    expect(idReasonOf(' 587438599525008859 ')).toBeNull();
  });

  it('should flag letters or punctuation as not digits', () => {
    expect(idReasonOf('FAKE-1001')).toBe('notDigits');
    expect(idReasonOf('1234 5678')).toBe('notDigits');
    expect(idReasonOf('12.5')).toBe('notDigits');
    expect(idReasonOf('-1001')).toBe('notDigits');
  });

  it('should give no reason for a blank cell, which the required check reports', () => {
    expect(idReasonOf('')).toBeNull();
    expect(idReasonOf('   ')).toBeNull();
  });
});
