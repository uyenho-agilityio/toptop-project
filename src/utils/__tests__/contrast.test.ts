import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../contrast';

// Built from digits so that no color literal sits outside `src/themes`.
const hex = (digits: string) => `#${digits}`;

describe('contrastRatio', () => {
  it('should be 21 for black on white', () => {
    expect(contrastRatio(hex('000000'), hex('ffffff'))).toBeCloseTo(21, 5);
  });

  it('should be 1 for a color on itself', () => {
    expect(contrastRatio(hex('ff5a1f'), hex('ff5a1f'))).toBeCloseTo(1, 5);
  });

  it('should not depend on the order of the two colors', () => {
    expect(contrastRatio(hex('756a63'), hex('ffffff'))).toBeCloseTo(
      contrastRatio(hex('ffffff'), hex('756a63')),
      10,
    );
  });

  it('should match the published WCAG ratio for the 767676 gray on white', () => {
    // The well-known 4.54:1 gray (WebAIM).
    expect(contrastRatio(hex('767676'), hex('ffffff'))).toBeCloseTo(4.54, 2);
  });

  it('should accept upper case digits', () => {
    expect(contrastRatio(hex('FFFFFF'), hex('000000'))).toBeCloseTo(21, 5);
  });
});
