import { act, renderHook } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { createElement, type ComponentProps, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useQueryEdit } from '../useQueryEdit';

// The shared helper that edits the URL query and keeps every other param (T-24).
const url = vi.hoisted(() => ({ search: '', replace: vi.fn() }));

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
  url.search = '';
  url.replace.mockClear();
});
afterEach(() => {
  vi.clearAllMocks();
});

describe('useQueryEdit', () => {
  it('should write the edited query on the current path', () => {
    const { result } = renderHook(() => useQueryEdit(), { wrapper });

    act(() => result.current(query => query.set('platform', 'shopee')));

    expect(String(url.replace.mock.calls[0][0])).toBe('/sales?platform=shopee');
  });

  it('should write the bare path when no param is left', () => {
    url.search = 'shop=a';
    const { result } = renderHook(() => useQueryEdit(), { wrapper });

    act(() => result.current(query => query.delete('shop')));

    expect(String(url.replace.mock.calls[0][0])).toBe('/sales');
  });

  it('should keep every other param of the URL', () => {
    url.search = 'period=monthly&tab=x';
    const { result } = renderHook(() => useQueryEdit(), { wrapper });

    act(() => result.current(query => query.delete('tab')));

    expect(String(url.replace.mock.calls[0][0])).toBe('/sales?period=monthly');
  });
});
