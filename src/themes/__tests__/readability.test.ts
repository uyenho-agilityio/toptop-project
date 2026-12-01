import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../../utils/contrast';

const read = (name: string) =>
  readFileSync(join(__dirname, '..', name), 'utf8');

const colors = (file: string) =>
  Object.fromEntries(
    [...read(file).matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)].map(
      match => [match[1], match[2]],
    ),
  );

// WCAG 2.x: 4.5 for body text, 3 for large or bold text and for graphics.
const TEXT = 4.5;
const LARGE_OR_GRAPHIC = 3;

const BACKGROUNDS = ['page', 'background', 'surface'];
const TEXT_TOKENS = [
  'foreground',
  'muted-foreground',
  'success',
  'warning',
  'danger',
];
const STATUS_TOKENS = ['success', 'warning', 'danger'];
const CHART_TOKENS = ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5'];

describe.each(['light.css', 'dark.css'])('readability of %s', file => {
  const theme = colors(file);
  const ratio = (foreground: string, background: string) =>
    contrastRatio(theme[foreground], theme[background]);

  it.each(TEXT_TOKENS.flatMap(token => BACKGROUNDS.map(bg => [token, bg])))(
    'should read %s text on %s at 4.5:1 or more',
    (token, background) => {
      expect(ratio(token, background)).toBeGreaterThanOrEqual(TEXT);
    },
  );

  it.each(STATUS_TOKENS)(
    'should read %s on its soft label background at 4.5:1 or more',
    token => {
      expect(ratio(token, `${token}-soft`)).toBeGreaterThanOrEqual(TEXT);
    },
  );

  it('should read primary-foreground on primary at 3:1 or more (button labels)', () => {
    expect(ratio('primary-foreground', 'primary')).toBeGreaterThanOrEqual(
      LARGE_OR_GRAPHIC,
    );
  });

  // Charts sit inside cards, so each series is checked against the card surface.
  it.each(CHART_TOKENS)('should show %s on a card at 3:1 or more', token => {
    expect(ratio(token, 'surface')).toBeGreaterThanOrEqual(LARGE_OR_GRAPHIC);
  });
});
