import { act, renderHook } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePeriod } from '../usePeriod';

const url = vi.hoisted(() => ({
  search: '',
  replace: vi.fn(),
}));

vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useSearchParams: () => new URLSearchParams(url.search),
  usePathname: () => '/en/sales',
  useRouter: () => ({ replace: url.replace, push: vi.fn(), prefetch: vi.fn() }),
}));

const wrapper = ({ children }: { children: ReactNode }) => (
  <NextIntlClientProvider locale="en" messages={{}}>
    {children}
  </NextIntlClientProvider>
);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  // 10:00 on Nov 23, 2026 in Vietnam.
  vi.setSystemTime(new Date('2026-11-23T03:00:00Z'));
  url.search = '';
  url.replace.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('usePeriod', () => {
  it('should use Weekly ending today when the URL has no period', () => {
    const { result } = renderHook(() => usePeriod(), { wrapper });

    expect(result.current.period).toBe('weekly');
    expect(result.current.range).toEqual({
      current: { from: '2026-11-17', to: '2026-11-23' },
      previous: { from: '2026-11-10', to: '2026-11-16' },
      days: 7,
    });
  });

  it('should read the period from the URL', () => {
    url.search = 'period=monthly';
    const { result } = renderHook(() => usePeriod(), { wrapper });

    expect(result.current.period).toBe('monthly');
    expect(result.current.range.current).toEqual({
      from: '2026-11-01',
      to: '2026-11-23',
    });
  });

  it('should fall back to Weekly for a tampered URL value', () => {
    url.search = 'period=yearly';
    const { result } = renderHook(() => usePeriod(), { wrapper });

    expect(result.current.period).toBe('weekly');
  });

  it('should keep every value of a repeated param', () => {
    url.search = 'shop=a&shop=b';
    const { result } = renderHook(() => usePeriod(), { wrapper });

    act(() => result.current.setPeriod('monthly'));

    const [href] = url.replace.mock.calls[0];
    const params = new URLSearchParams(String(href).split('?')[1]);
    expect(params.getAll('shop')).toEqual(['a', 'b']);
    expect(params.get('period')).toBe('monthly');
  });

  it('should write the new period to the URL and keep the other params', () => {
    url.search = 'tab=orders&period=weekly';
    const { result } = renderHook(() => usePeriod(), { wrapper });

    act(() => result.current.setPeriod('daily'));

    expect(url.replace).toHaveBeenCalledTimes(1);
    const [href, options] = url.replace.mock.calls[0];
    const [pathname, search] = String(href).split('?');
    expect(pathname).toBe('/en/sales');
    expect(Object.fromEntries(new URLSearchParams(search))).toEqual({
      tab: 'orders',
      period: 'daily',
    });
    expect(options).toMatchObject({ scroll: false });
  });
});
