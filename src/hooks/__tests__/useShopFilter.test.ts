import { act, renderHook } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { createElement, type ComponentProps, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FilterShop } from '@/types';
import { useShopFilter } from '../useShopFilter';

// The platform and shop filter, kept in the URL (T-23, Q-FLT-1, Q-FLT-2).
const url = vi.hoisted(() => ({ search: '', replace: vi.fn() }));

vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useSearchParams: () => new URLSearchParams(url.search),
  usePathname: () => '/sales',
  useRouter: () => ({ replace: url.replace, push: vi.fn(), prefetch: vi.fn() }),
}));

const TIKTOK = '00000000-0000-4000-8000-000000000001';
const SHOPEE = '00000000-0000-4000-8000-000000000003';
const shops: FilterShop[] = [
  { id: TIKTOK, name: 'Mộc Mạc Official', platform: 'tiktok_shop' },
  { id: SHOPEE, name: 'Mộc Mạc Shopee', platform: 'shopee' },
];

const wrapper = ({ children }: { children: ReactNode }) => {
  const props: ComponentProps<typeof NextIntlClientProvider> = {
    locale: 'en',
    messages: {},
    children,
  };
  return createElement(NextIntlClientProvider, props);
};

const lastUrl = () => String(url.replace.mock.calls.at(-1)?.[0]);

beforeEach(() => {
  url.search = '';
  url.replace.mockClear();
});
afterEach(() => {
  vi.clearAllMocks();
});

describe('useShopFilter', () => {
  it('should read All when the URL has no platform or shop', () => {
    const { result } = renderHook(() => useShopFilter(shops), { wrapper });

    expect(result.current.filter.platform).toBe(null);
    expect(result.current.filter.shopId).toBe(null);
  });

  it('should read the platform and shop from the URL', () => {
    url.search = `platform=shopee&shop=${SHOPEE}`;
    const { result } = renderHook(() => useShopFilter(shops), { wrapper });

    expect(result.current.filter.platform).toBe('shopee');
    expect(result.current.filter.shopId).toBe(SHOPEE);
  });

  it('should set the platform and keep the period in the URL', () => {
    url.search = 'period=monthly';
    const { result } = renderHook(() => useShopFilter(shops), { wrapper });

    act(() => result.current.setPlatform('shopee'));

    expect(lastUrl()).toBe('/sales?period=monthly&platform=shopee');
  });

  it('should clear the shop when a platform is chosen that the shop is not on', () => {
    url.search = `shop=${TIKTOK}`;
    const { result } = renderHook(() => useShopFilter(shops), { wrapper });

    act(() => result.current.setPlatform('shopee'));

    expect(lastUrl()).toBe('/sales?platform=shopee');
  });

  it('should keep the shop when the platform chosen is the shop platform', () => {
    url.search = `shop=${TIKTOK}`;
    const { result } = renderHook(() => useShopFilter(shops), { wrapper });

    act(() => result.current.setPlatform('tiktok_shop'));

    expect(lastUrl()).toBe(`/sales?shop=${TIKTOK}&platform=tiktok_shop`);
  });

  it('should keep the shop when All platforms is chosen', () => {
    url.search = `platform=shopee&shop=${SHOPEE}`;
    const { result } = renderHook(() => useShopFilter(shops), { wrapper });

    act(() => result.current.setPlatform(null));

    expect(lastUrl()).toBe(`/sales?shop=${SHOPEE}`);
  });

  it('should set the shop, and remove it for All shops', () => {
    const { result } = renderHook(() => useShopFilter(shops), { wrapper });

    act(() => result.current.setShop(TIKTOK));
    expect(lastUrl()).toBe(`/sales?shop=${TIKTOK}`);

    act(() => result.current.setShop(null));
    expect(lastUrl()).toBe('/sales');
  });
});
