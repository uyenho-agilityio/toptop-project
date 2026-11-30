import { describe, expect, it } from 'vitest';
import { cn } from '../styles';

describe('cn', () => {
  it('should join class names and drop falsy values', () => {
    expect(cn('a', false, undefined, 'b')).toBe('a b');
  });

  it('should let the last Tailwind utility win', () => {
    expect(cn('p-2', 'p-4')).toBe('p-4');
  });
});
