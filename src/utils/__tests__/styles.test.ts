import { describe, expect, it } from 'vitest';
import { FILLS, VARIANTS } from '@/constants';
import { cn, variantClasses, variantTextClass } from '../styles';

describe('cn', () => {
  it('should join class names and drop falsy values', () => {
    expect(cn('a', false, undefined, 'b')).toBe('a b');
  });

  it('should let the last Tailwind utility win', () => {
    expect(cn('p-2', 'p-4')).toBe('p-4');
  });

  it('should know the size scale of the theme', () => {
    expect(cn('p-md', 'p-lg')).toBe('p-lg');
    expect(cn('px-lg', 'p-0')).toBe('p-0');
    expect(cn('gap-sm', 'gap-2xs')).toBe('gap-2xs');
    expect(cn('rounded-md', 'rounded-full')).toBe('rounded-full');
    expect(cn('shadow-sm', 'shadow-md')).toBe('shadow-md');
    expect(cn('h-control-sm', 'h-control-lg')).toBe('h-control-lg');
    expect(cn('size-icon-sm', 'size-icon-md')).toBe('size-icon-md');
  });

  it('should treat text-md as a font size, not a color', () => {
    expect(cn('text-md', 'text-primary-foreground')).toBe(
      'text-md text-primary-foreground',
    );
    expect(cn('text-2xs', 'text-md')).toBe('text-md');
  });
});

const pairs = VARIANTS.flatMap(variant =>
  FILLS.map(fill => [variant, fill] as const),
);

describe('variantClasses', () => {
  it.each(pairs)('should have classes for %s %s', (variant, fill) => {
    expect(variantClasses(variant, fill)).not.toBe('');
  });

  it.each(VARIANTS)(
    'should paint solid %s with the color and the one solid foreground',
    variant => {
      const classes = variantClasses(variant, 'solid').split(' ');
      expect(classes).toContain(`bg-${variant}`);
      expect(classes).toContain(`text-${variant}-foreground`);
    },
  );

  it.each(VARIANTS)(
    'should paint soft %s with its soft and text shades',
    variant => {
      const classes = variantClasses(variant, 'soft').split(' ');
      expect(classes).toContain(`bg-${variant}-soft`);
      expect(classes).toContain(`text-${variant}-text`);
    },
  );

  it.each(VARIANTS)(
    'should paint outline %s with a border and the text shade',
    variant => {
      const classes = variantClasses(variant, 'outline').split(' ');
      expect(classes).toContain(`border-${variant}`);
      expect(classes).toContain(`text-${variant}-text`);
      expect(classes).toContain('bg-transparent');
    },
  );

  it.each(VARIANTS)(
    'should paint ghost %s with only the text shade',
    variant => {
      const classes = variantClasses(variant, 'ghost').split(' ');
      expect(classes).toContain(`text-${variant}-text`);
      expect(classes).toContain('bg-transparent');
      expect(classes).toContain('border-transparent');
    },
  );

  it.each(pairs)(
    'should only change %s %s on hover when it is an enabled control',
    (variant, fill) => {
      const hovers = variantClasses(variant, fill)
        .split(' ')
        .filter(name => name.includes('hover:'));
      expect(hovers.length).toBeGreaterThan(0);
      for (const name of hovers)
        expect(name.startsWith('enabled:hover:')).toBe(true);
    },
  );
});

describe('variantTextClass', () => {
  it.each(VARIANTS)(
    'should color plain %s text with its text shade',
    variant => {
      expect(variantTextClass(variant)).toBe(`text-${variant}-text`);
    },
  );
});
