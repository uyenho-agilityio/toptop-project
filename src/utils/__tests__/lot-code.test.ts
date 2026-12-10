import { describe, expect, it } from 'vitest';
import { generateLotCode } from '../lot-code';

describe('generateLotCode', () => {
  it('should build LOT, the receiving date as YYMMDD, and a four-character suffix', () => {
    expect(generateLotCode('2026-12-10', () => 0)).toBe('LOT-261210-AAAA');
  });

  it('should use only letters and digits in the suffix', () => {
    const code = generateLotCode('2026-12-10', () => 0.37);

    expect(code).toMatch(/^LOT-261210-[A-Z2-9]{4}$/);
  });

  it('should give a different suffix when the random source gives a different value', () => {
    expect(generateLotCode('2026-12-10', () => 0)).not.toBe(
      generateLotCode('2026-12-10', () => 0.5),
    );
  });
});
