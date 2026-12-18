import { act, renderHook } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { createElement, type ComponentProps, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePeriod } from '../usePeriod';

const url = vi.hoisted(() => ({
  search: '',
  replace: vi.fn(),
}));

vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useSearchParams: () => new URLSearchParams(url.search),
  usePathname: () => '/sales',
  useRouter: () => ({ replace: url.replace, push: vi.fn(), prefetch: vi.fn() }),
}));

const wrapper = ({ children }: { children: ReactNode }) => {
  const props: ComponentProps<typeof NextIntlClientProvider> = {
    locale: 'en',
    messages: {},
    children,
  };
  return createElement(NextIntlClientProvider, props);
};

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
    expect(pathname).toBe('/sales');
    expect(Object.fromEntries(new URLSearchParams(search))).toEqual({
      tab: 'orders',
      period: 'daily',
    });
    expect(options).toMatchObject({ scroll: false });
  });

  it('should read the custom range from the URL', () => {
    url.search = 'period=custom&from=2026-11-05&to=2026-11-10';
    const { result } = renderHook(() => usePeriod(), { wrapper });

    expect(result.current.period).toBe('custom');
    expect(result.current.range).toEqual({
      current: { from: '2026-11-05', to: '2026-11-10' },
      previous: { from: '2026-10-30', to: '2026-11-04' },
      days: 6,
    });
  });

  it('should write the custom range and custom period to the URL', () => {
    url.search = 'tab=orders';
    const { result } = renderHook(() => usePeriod(), { wrapper });

    act(() => result.current.setCustomRange('2026-11-02', '2026-11-08'));

    const [href] = url.replace.mock.calls[0];
    const [pathname, search] = String(href).split('?');
    expect(pathname).toBe('/sales');
    expect(Object.fromEntries(new URLSearchParams(search))).toEqual({
      tab: 'orders',
      period: 'custom',
      from: '2026-11-02',
      to: '2026-11-08',
    });
  });

  it('should remove the custom dates when a quick period is pressed', () => {
    url.search = 'period=custom&from=2026-11-05&to=2026-11-10';
    const { result } = renderHook(() => usePeriod(), { wrapper });

    act(() => result.current.setPeriod('monthly'));

    expect(String(url.replace.mock.calls[0][0])).toBe('/sales?period=monthly');
  });

  it('should clear the card filters but keep shop when the period changes', () => {
    url.search = 'status=cancelled&cancelledBy=System&shop=a&platform=tiktok';
    const { result } = renderHook(() => usePeriod(), { wrapper });

    act(() => result.current.setPeriod('monthly'));

    const [href] = url.replace.mock.calls[0];
    const params = new URLSearchParams(String(href).split('?')[1]);
    expect(params.has('status')).toBe(false);
    expect(params.has('cancelledBy')).toBe(false);
    expect(params.get('shop')).toBe('a');
    expect(params.get('platform')).toBe('tiktok');
  });

  it('should clear the card filters when a custom range is picked', () => {
    url.search = 'status=cancelled&cancelledBy=System&shop=a';
    const { result } = renderHook(() => usePeriod(), { wrapper });

    act(() => result.current.setCustomRange('2026-10-15', '2026-10-31'));

    const [href] = url.replace.mock.calls[0];
    const params = new URLSearchParams(String(href).split('?')[1]);
    expect(params.has('status')).toBe(false);
    expect(params.has('cancelledBy')).toBe(false);
    expect(params.get('shop')).toBe('a');
    expect(params.get('from')).toBe('2026-10-15');
  });

  it('should go back to the first page when the period changes', () => {
    url.search = 'page=3&pageSize=50&shop=a';
    const { result } = renderHook(() => usePeriod(), { wrapper });

    act(() => result.current.setPeriod('monthly'));

    const [href] = url.replace.mock.calls[0];
    const params = new URLSearchParams(String(href).split('?')[1]);
    expect(params.has('page')).toBe(false);
    expect(params.get('pageSize')).toBe('50');
    expect(params.get('shop')).toBe('a');
  });
});
