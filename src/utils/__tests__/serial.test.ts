import { describe, expect, it } from 'vitest';
import { checkSerialEntry, parseSerialList, parseSerialRange } from '../serial';

describe('parseSerialList', () => {
  it('should split a pasted list on new lines, commas, spaces and tabs', () => {
    const result = parseSerialList('SN001\nSN002, SN003\tSN004  SN005');

    expect(result.serials).toEqual([
      'SN001',
      'SN002',
      'SN003',
      'SN004',
      'SN005',
    ]);
    expect(result.repeated).toEqual([]);
  });

  it('should report a serial that appears twice in the list', () => {
    const result = parseSerialList('SN001\nSN002\nSN001');

    expect(result.repeated).toEqual(['SN001']);
  });

  it('should ignore empty pieces', () => {
    expect(parseSerialList(' \n ,, \n').serials).toEqual([]);
  });
});

describe('parseSerialRange', () => {
  it('should list every serial from the first to the last', () => {
    expect(parseSerialRange('860000000001', '860000000003')).toEqual([
      '860000000001',
      '860000000002',
      '860000000003',
    ]);
  });

  it('should refuse a range whose ends have different lengths', () => {
    expect(() => parseSerialRange('8600001', '86000010')).toThrow(
      'serial_range_length',
    );
  });

  it('should refuse a range with a letter in it', () => {
    expect(() => parseSerialRange('SN01', 'SN03')).toThrow(
      'serial_range_digits',
    );
  });

  it('should refuse a range whose first serial is after the last', () => {
    expect(() => parseSerialRange('20', '10')).toThrow('serial_range_order');
  });

  it('should refuse a range of more than 1000 serials', () => {
    expect(() => parseSerialRange('1000', '2001')).toThrow(
      'serial_range_too_big',
    );
  });
});

describe('checkSerialEntry', () => {
  it('should accept a list whose count equals the quantity and has no repeats', () => {
    expect(checkSerialEntry(['SN1', 'SN2'], 2)).toEqual({ ok: true });
  });

  it('should refuse a count that differs from the quantity', () => {
    expect(checkSerialEntry(['SN1'], 2)).toEqual({
      ok: false,
      reason: 'serial_count_mismatch',
    });
  });

  it('should refuse a repeated serial in the entry', () => {
    expect(checkSerialEntry(['SN1', 'SN1'], 2)).toEqual({
      ok: false,
      reason: 'serial_repeated',
    });
  });

  it('should refuse a serial with a space or a symbol in it', () => {
    expect(checkSerialEntry(['SN 1'], 1)).toEqual({
      ok: false,
      reason: 'serial_invalid',
    });
  });
});
