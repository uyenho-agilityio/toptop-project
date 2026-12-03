import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio, mixOklab } from '../../utils/contrast';

const read = (name: string) =>
  readFileSync(join(__dirname, '..', name), 'utf8');

const hexColors = (file: string) =>
  Object.fromEntries(
    [...read(file).matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)].map(
      match => [match[1], match[2]],
    ),
  );

// WCAG 2.x: 4.5 for body text, 3 for large or bold text and for graphics.
const TEXT = 4.5;
const LARGE_OR_GRAPHIC = 3;

const VARIANTS = ['primary', 'secondary', 'success', 'warning', 'error'];
const STATUS = ['success', 'warning', 'error'];
const BACKGROUNDS = ['page', 'background', 'surface'];
const TEXT_TOKENS = ['foreground', 'muted-foreground'];
const CHART_TOKENS = ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5'];

const palette = hexColors('palette.css');
const solidForeground = hexColors('tokens.css')['solid-foreground'];
const KEYWORDS: Record<string, string> = {
  black: `#${'000000'}`,
  white: `#${'ffffff'}`,
};

// Every palette color each variant can take: the role options set in
// palette.css for primary and secondary, the fixed color for a status.
const optionsOf = (variant: string) => {
  if (STATUS.includes(variant)) return [[variant, palette[variant]]];
  const pattern = new RegExp(
    `--${variant}:\\s*var\\(--palette-([\\w-]+)\\)`,
    'g',
  );
  return [...read('palette.css').matchAll(pattern)].map(match => [
    match[1],
    palette[`palette-${match[1]}`],
  ]);
};

const ALL_COLORS = [
  ...Object.keys(palette).filter(name => name.startsWith('palette-')),
  ...STATUS,
];

describe('palette', () => {
  it('should offer three colors for primary and for secondary', () => {
    expect(optionsOf('primary').map(([name]) => name)).toEqual([
      'orange',
      'yellow',
      'blue',
    ]);
    expect(optionsOf('secondary').map(([name]) => name)).toEqual([
      'neutral',
      'yellow',
      'blue',
    ]);
  });

  it.each(ALL_COLORS)(
    'should read solid-foreground on %s at 4.5:1 or more',
    name => {
      expect(
        contrastRatio(solidForeground, palette[name]),
      ).toBeGreaterThanOrEqual(TEXT);
    },
  );
});

describe.each(['light.css', 'dark.css'])('readability of %s', file => {
  const theme = hexColors(file);
  const css = read(file);

  // `--{variant}-{shade}: color-mix(in oklab, var(--{variant}) P%, OTHER)`.
  const derive = (variant: string, shade: string, color: string) => {
    const match = css.match(
      new RegExp(
        `--${variant}-${shade}:\\s*color-mix\\(in oklab, var\\(--${variant}\\) (\\d+)%, (?:var\\(--([\\w-]+)\\)|(black|white))\\)`,
      ),
    );
    if (!match) throw new Error(`--${variant}-${shade} is not a color-mix`);
    const other = match[2] ? theme[match[2]] : KEYWORDS[match[3]];
    return mixOklab(color, other, Number(match[1]));
  };

  it.each(TEXT_TOKENS.flatMap(token => BACKGROUNDS.map(bg => [token, bg])))(
    'should read %s text on %s at 4.5:1 or more',
    (token, background) => {
      expect(
        contrastRatio(theme[token], theme[background]),
      ).toBeGreaterThanOrEqual(TEXT);
    },
  );

  const pairs = VARIANTS.flatMap(variant =>
    optionsOf(variant).map(([name, color]) => [variant, name, color]),
  );

  it.each(pairs)(
    'should read %s text (%s) on its soft shade and on a card at 4.5:1 or more',
    (variant, _name, color) => {
      const text = derive(variant, 'text', color);
      expect(
        contrastRatio(text, derive(variant, 'soft', color)),
      ).toBeGreaterThanOrEqual(TEXT);
      expect(contrastRatio(text, theme.surface)).toBeGreaterThanOrEqual(TEXT);
    },
  );

  // A chart color is a value, or the primary color itself or mixed.
  const chartColor = (token: string, primary: string) => {
    if (theme[token]) return theme[token];
    if (new RegExp(`--${token}:\\s*var\\(--primary\\);`).test(css)) {
      return primary;
    }
    const match = css.match(
      new RegExp(
        `--${token}:\\s*color-mix\\(in oklab, var\\(--primary\\) (\\d+)%, (black|white)\\)`,
      ),
    );
    if (!match) throw new Error(`--${token} is not a color`);
    return mixOklab(primary, KEYWORDS[match[2]], Number(match[1]));
  };

  // Charts sit inside cards, so each series is checked against the card
  // surface, with every primary color for a series that follows it.
  it.each(
    CHART_TOKENS.flatMap(token =>
      optionsOf('primary').map(([name, color]) => [token, name, color]),
    ),
  )(
    'should show %s on a card at 3:1 or more (primary %s)',
    (token, _name, color) => {
      expect(
        contrastRatio(chartColor(token, color), theme.surface),
      ).toBeGreaterThanOrEqual(LARGE_OR_GRAPHIC);
    },
  );
});
