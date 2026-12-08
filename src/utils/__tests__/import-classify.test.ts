import { describe, expect, it } from 'vitest';
import { classifyRow, findRepeatedKeys } from '../import-classify';

// Each row of a valid file is new, updated or unchanged (spec Q-DUP-2). The
// stored values are undefined when no record has the row's key.
describe('classifyRow', () => {
  const stored = { status: 'completed', quantity: 2, note: null };

  it('should classify a row whose key is not stored as new', () => {
    expect(classifyRow(undefined, { status: 'completed', quantity: 2 })).toBe(
      'new',
    );
  });

  it('should classify a stored row with every value the same as unchanged', () => {
    expect(
      classifyRow(stored, { status: 'completed', quantity: 2, note: null }),
    ).toBe('unchanged');
  });

  it('should classify a stored row with one value different as updated', () => {
    expect(
      classifyRow(stored, { status: 'shipping', quantity: 2, note: null }),
    ).toBe('updated');
  });

  it('should treat a missing value and a null value as the same', () => {
    expect(classifyRow({ note: null }, { note: undefined })).toBe('unchanged');
  });

  it('should compare a number with its text form as the same value', () => {
    expect(classifyRow({ spend: '1234567' }, { spend: 1234567 })).toBe(
      'unchanged',
    );
  });

  it('should classify as updated when the row drops a stored value', () => {
    expect(classifyRow({ note: 'Gift', quantity: 2 }, { quantity: 2 })).toBe(
      'updated',
    );
  });
});

describe('findRepeatedKeys', () => {
  it('should give each repeated key once, in the order it first repeats', () => {
    expect(findRepeatedKeys(['a', 'b', 'a', 'c', 'b', 'a'])).toEqual([
      'a',
      'b',
    ]);
  });

  it('should give nothing when every key is unique', () => {
    expect(findRepeatedKeys(['a', 'b', 'c'])).toEqual([]);
  });
});
