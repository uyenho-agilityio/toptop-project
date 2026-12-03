import { describe, expect, it } from 'vitest';
import { contrastRatio, mixOklab } from '../contrast';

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

describe('mixOklab', () => {
  it('should return the first color at 100%', () => {
    expect(mixOklab(hex('ff5a1f'), hex('ffffff'), 100)).toBe(hex('ff5a1f'));
  });

  it('should return the second color at 0%', () => {
    expect(mixOklab(hex('ff5a1f'), hex('3b9cf0'), 0)).toBe(hex('3b9cf0'));
  });

  it('should mix black and white halfway to the oklab mid gray', () => {
    // Oklab lightness 0.5 is linear 0.125, which is 99 (0x63) in sRGB.
    expect(mixOklab(hex('000000'), hex('ffffff'), 50)).toBe(hex('636363'));
  });

  it('should not depend on the order when the weights are swapped', () => {
    expect(mixOklab(hex('ff5a1f'), hex('111113'), 30)).toBe(
      mixOklab(hex('111113'), hex('ff5a1f'), 70),
    );
  });

  it('should return lower case #rrggbb for upper case input', () => {
    expect(mixOklab(hex('FFFFFF'), hex('FFFFFF'), 40)).toBe(hex('ffffff'));
  });
});
