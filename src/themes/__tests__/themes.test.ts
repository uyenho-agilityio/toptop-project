import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PRIMARY_COLORS, SECONDARY_COLORS } from '@/constants';

const themesDir = join(__dirname, '..');
const srcDir = join(themesDir, '..');
const read = (name: string) => readFileSync(join(themesDir, name), 'utf8');

const VARIANTS = [
  'primary',
  'secondary',
  'success',
  'warning',
  'error',
  'info',
];
const NEUTRALS = [
  'page',
  'background',
  'surface',
  'border',
  'foreground',
  'muted-foreground',
];
const CHARTS = ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5'];
const SHADOWS = ['shadow-xs', 'shadow-sm', 'shadow-md', 'shadow-lg'];
const DERIVED = VARIANTS.flatMap(variant => [
  `${variant}-soft`,
  `${variant}-text`,
]);

// Every theme file sets the same tokens and nothing else.
const THEME_TOKENS = [...NEUTRALS, ...CHARTS, ...SHADOWS, ...DERIVED].sort();

// The colors mapped to Tailwind, each to the variable of the same name.
const MAPPED_COLORS = [
  ...VARIANTS,
  ...DERIVED,
  'solid-foreground',
  'ring',
  ...NEUTRALS,
  ...CHARTS,
];

const declaredTokens = (css: string) =>
  [
    ...new Set(
      [...css.matchAll(/^\s*--([\w-]+)\s*:/gm)].map(match => match[1]),
    ),
  ].sort();

const SCALE = ['2xs', 'xs', 'sm', 'md', 'lg', 'xl', '2xl'];
// Each namespace of the size scale, with the steps it defines.
const SCALE_TOKENS = [
  ...SCALE.map(step => `spacing-${step}`),
  ...SCALE.map(step => `radius-${step}`),
  ...SCALE.map(step => `text-${step}`),
  ...['xs', 'sm', 'md', 'lg', 'xl'].map(step => `spacing-control-${step}`),
  ...SCALE.map(step => `spacing-icon-${step}`),
];

// An arbitrary value for a size, such as p-[13px] or text-[15px].
const ARBITRARY_SIZE =
  /(?<![\w-])-?(?:p[xytrblse]?|m[xytrblse]?|gap(?:-[xy])?|space-[xy]|w|h|size|min-[wh]|max-[wh]|text|leading|tracking|rounded(?:-[a-z]{1,2})?|shadow|inset(?:-[xy])?|top|right|bottom|left|basis|translate-[xy]|border(?:-[trblxy])?|ring|outline)-\[/;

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

  it('should set the palette, the roles and the status colors in palette.css', () => {
    expect(declaredTokens(read('palette.css'))).toEqual(
      [
        'palette-orange',
        'palette-yellow',
        'palette-blue',
        'palette-neutral',
        'primary',
        'secondary',
        ...VARIANTS.slice(2),
      ].sort(),
    );
  });

  it('should make orange the default primary and neutral the default secondary', () => {
    const palette = read('palette.css');

    expect(palette).toContain(
      ":root,\n[data-primary='orange'] {\n  --primary: var(--palette-orange);",
    );
    expect(palette).toContain(
      ":root,\n[data-secondary='neutral'] {\n  --secondary: var(--palette-neutral);",
    );
  });

  it('should have a palette.css selector for every color a person can pick', () => {
    const palette = read('palette.css');

    for (const color of PRIMARY_COLORS) {
      expect(palette).toContain(
        `[data-primary='${color}'] {\n  --primary: var(--palette-${color});`,
      );
    }
    for (const color of SECONDARY_COLORS) {
      expect(palette).toContain(
        `[data-secondary='${color}'] {\n  --secondary: var(--palette-${color});`,
      );
    }
  });

  it('should map every color token to a Tailwind color and reset the default palette', () => {
    const tokens = read('tokens.css');

    expect(tokens).toContain('--color-*: initial;');
    for (const token of MAPPED_COLORS) {
      expect(tokens).toContain(`--color-${token}: var(--${token});`);
    }
    for (const shadow of SHADOWS) {
      expect(tokens).toContain(`--${shadow}: var(--${shadow});`);
    }
  });

  it('should define the size scale and no card-only radius', () => {
    const tokens = read('tokens.css');

    for (const token of SCALE_TOKENS) {
      expect(tokens).toMatch(new RegExp(`--${token}: \\d+px;`));
    }
    expect(tokens).not.toContain('--radius-card');
  });

  it('should load Inter as the sans font', () => {
    expect(read('tokens.css')).toMatch(/--font-sans:\s*var\(--font-inter\)/);
  });

  it('should not use an arbitrary size value in any file outside src/themes', () => {
    const offenders = sourceFiles(srcDir)
      .filter(path => !path.startsWith(themesDir))
      .filter(
        path => !path.includes('__tests__') && !/\.test\.tsx?$/.test(path),
      )
      .filter(path => ARBITRARY_SIZE.test(readFileSync(path, 'utf8')))
      .map(path => relative(srcDir, path));

    expect(offenders).toEqual([]);
  });

  it('should give every solid fill the one solid-foreground', () => {
    const tokens = read('tokens.css');

    expect(tokens).toMatch(/--solid-foreground: #[0-9a-f]{6};/);
    for (const name of [...VARIANTS, 'destructive']) {
      expect(tokens).toContain(
        `--color-${name}-foreground: var(--solid-foreground);`,
      );
    }
    expect(tokens).not.toMatch(/--(?!solid-)[\w-]+-foreground: #/);
  });

  it('should keep globals.css free of token values', () => {
    const globals = read('globals.css');

    expect(declaredTokens(globals)).toEqual([]);
    for (const file of ['tokens.css', 'palette.css', 'light.css', 'dark.css']) {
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
