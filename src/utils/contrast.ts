const toLinear = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;

const toGamma = (value: number) =>
  value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;

/** The three sRGB channels of a `#rrggbb` color, from 0 to 1. */
const channels = (hex: string) =>
  [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16) / 255);

/** WCAG relative luminance of a `#rrggbb` color. */
const luminance = (hex: string) => {
  const [r, g, b] = channels(hex).map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG contrast ratio of two `#rrggbb` colors, from 1 to 21. */
export const contrastRatio = (foreground: string, background: string) => {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

// Oklab, from https://bottosson.github.io/posts/oklab/.
const toOklab = (hex: string) => {
  const [r, g, b] = channels(hex).map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};

const fromOklab = ([lightness, a, b]: number[]) => {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return `#${linear
    .map(value => Math.round(Math.min(1, Math.max(0, toGamma(value))) * 255))
    .map(value => value.toString(16).padStart(2, '0'))
    .join('')}`;
};

/**
 * The `#rrggbb` color that CSS `color-mix(in oklab, first P%, second)` gives,
 * so the contrast of derived theme colors can be checked in tests.
 */
export const mixOklab = (
  first: string,
  second: string,
  firstPercent: number,
) => {
  const weight = firstPercent / 100;
  const a = toOklab(first);
  const b = toOklab(second);
  return fromOklab(
    a.map((value, index) => value * weight + b[index] * (1 - weight)),
  );
};
