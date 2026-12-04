import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFilterQuery } from '../useFilterQuery';

const url = vi.hoisted(() => ({ search: '' }));

vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useSearchParams: () => new URLSearchParams(url.search),
}));

beforeEach(() => {
  url.search = '';
});

describe('useFilterQuery', () => {
  it('should return the filter params of the current URL, shop and platform included (T-23)', () => {
    url.search =
      'period=custom&from=2026-11-01&to=2026-11-23&platform=shopee&shop=a';
    const { result } = renderHook(() => useFilterQuery());

    expect(result.current).toBe(
      '?period=custom&from=2026-11-01&to=2026-11-23&platform=shopee&shop=a',
    );
  });

  it('should return an empty string when the URL has no filter', () => {
    url.search = 'tab=x';
    const { result } = renderHook(() => useFilterQuery());

    expect(result.current).toBe('');
  });
});
