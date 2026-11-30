import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const themesDir = join(__dirname, '..');
const srcDir = join(themesDir, '..');
const read = (name: string) => readFileSync(join(themesDir, name), 'utf8');

// Color tokens from docs/spec/m1-i18n-theme-seed.md, "Color tokens".
const COLOR_TOKENS = [
  'primary',
  'primary-foreground',
  'ring',
  'page',
  'background',
  'surface',
  'border',
  'foreground',
  'muted-foreground',
  'success',
  'success-soft',
  'warning',
  'warning-soft',
  'danger',
  'danger-soft',
  'chart-1',
  'chart-2',
  'chart-3',
  'chart-4',
  'chart-5',
];
// Every theme file sets the colors and the card shadow.
const THEME_TOKENS = [...COLOR_TOKENS, 'shadow-card'].sort();

const declaredTokens = (css: string) =>
  [...css.matchAll(/^\s*--([\w-]+)\s*:/gm)].map(match => match[1]).sort();

const COLOR_LITERAL =
  /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\(|\[(?:color:)?#/;

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(tsx?|css)$/.test(name) ? [path] : [];
  });

describe('theme files', () => {
  it.each(['light.css', 'dark.css'])(
    'should set every theme token in %s and nothing else',
    file => {
      expect(declaredTokens(read(file))).toEqual(THEME_TOKENS);
    },
  );

  it('should use light by default and dark when data-theme is set', () => {
    expect(read('light.css')).toContain(":root,\n[data-theme='light']");
    expect(read('dark.css')).toContain("[data-theme='dark']");
  });

  it('should map every color token to a Tailwind color and reset the default palette', () => {
    const tokens = read('tokens.css');

    expect(tokens).toContain('--color-*: initial;');
    for (const token of COLOR_TOKENS) {
      expect(tokens).toContain(`--color-${token}: var(--${token});`);
    }
    expect(tokens).toContain('--radius-card:');
    expect(tokens).toContain('--shadow-card: var(--shadow-card);');
  });

  it('should keep globals.css free of token values', () => {
    const globals = read('globals.css');

    expect(declaredTokens(globals)).toEqual([]);
    for (const file of ['tokens.css', 'light.css', 'dark.css']) {
      expect(globals).toContain(`@import './${file}';`);
    }
  });

  it('should not hard-code a color in any file outside src/themes', () => {
    const offenders = sourceFiles(srcDir)
      .filter(path => !path.startsWith(themesDir))
      .filter(path => COLOR_LITERAL.test(readFileSync(path, 'utf8')))
      .map(path => relative(srcDir, path));

    expect(offenders).toEqual([]);
  });
});
