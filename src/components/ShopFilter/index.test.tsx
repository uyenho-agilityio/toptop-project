import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FilterShop } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { ShopFilter } from '.';

// The platform and shop selects next to the period filter (T-23, Q-FLT-1).
const url = vi.hoisted(() => ({ search: '', replace: vi.fn() }));

vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useSearchParams: () => new URLSearchParams(url.search),
  usePathname: () => '/sales',
  useRouter: () => ({ replace: url.replace, push: vi.fn(), prefetch: vi.fn() }),
}));

const TIKTOK_A = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Mộc Mạc Official',
  platform: 'tiktok_shop',
} as const;
const TIKTOK_B = {
  id: '00000000-0000-4000-8000-000000000002',
  name: 'Mộc Mạc Gốm',
  platform: 'tiktok_shop',
} as const;
const SHOPEE_C = {
  id: '00000000-0000-4000-8000-000000000003',
  name: 'Mộc Mạc Shopee',
  platform: 'shopee',
} as const;
const mixed: FilterShop[] = [TIKTOK_A, TIKTOK_B, SHOPEE_C];

beforeEach(() => {
  url.search = '';
  url.replace.mockClear();
});
afterEach(cleanup);

describe('ShopFilter', () => {
  it('should show the platform and shop selects when both have a choice', () => {
    renderWithIntl(<ShopFilter shops={mixed} />);

    expect(
      screen.getByRole('combobox', { name: 'Platform' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Shop' })).toBeInTheDocument();
  });

  it('should hide the platform select when every active shop is on one platform', () => {
    renderWithIntl(<ShopFilter shops={[TIKTOK_A, TIKTOK_B]} />);

    expect(
      screen.queryByRole('combobox', { name: 'Platform' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Shop' })).toBeInTheDocument();
  });

  it('should keep the shop select visible but disabled when the chosen platform has one shop', () => {
    url.search = 'platform=shopee';
    renderWithIntl(<ShopFilter shops={mixed} />);

    expect(screen.getByRole('combobox', { name: 'Shop' })).toBeDisabled();
  });

  it('should show the shop select disabled and hide the platform select when there is one shop', () => {
    renderWithIntl(<ShopFilter shops={[TIKTOK_A]} />);

    expect(
      screen.queryByRole('combobox', { name: 'Platform' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Shop' })).toBeDisabled();
  });
  it('should give the selects a fixed width, so the page does not jump when the text changes', () => {
    renderWithIntl(<ShopFilter shops={mixed} />);

    // The box around each select carries the width, not the select's longest option.
    const platform = screen.getByRole('combobox', { name: 'Platform' });
    const shop = screen.getByRole('combobox', { name: 'Shop' });
    expect(platform.parentElement).toHaveClass('w-40');
    expect(shop.parentElement).toHaveClass('w-56');
  });

  it('should list All platforms and each platform with an active shop', () => {
    renderWithIntl(<ShopFilter shops={mixed} />);

    const platform = screen.getByRole('combobox', { name: 'Platform' });
    expect(
      within(platform)
        .getAllByRole('option')
        .map(o => o.textContent),
    ).toEqual(['All platforms', 'TikTok Shop', 'Shopee']);
  });

  it('should list only the shops of the chosen platform', () => {
    url.search = 'platform=tiktok_shop';
    renderWithIntl(<ShopFilter shops={mixed} />);

    const shop = screen.getByRole('combobox', { name: 'Shop' });
    expect(
      within(shop)
        .getAllByRole('option')
        .map(o => o.textContent),
    ).toEqual(['All shops', 'Mộc Mạc Official', 'Mộc Mạc Gốm']);
  });

  it('should write the platform to the URL when a platform is chosen', async () => {
    renderWithIntl(<ShopFilter shops={mixed} />);

    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Platform' }),
      'shopee',
    );

    expect(String(url.replace.mock.calls[0][0])).toBe('/sales?platform=shopee');
  });

  it('should write the shop to the URL when a shop is chosen', async () => {
    renderWithIntl(<ShopFilter shops={mixed} />);

    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Shop' }),
      SHOPEE_C.id,
    );

    expect(String(url.replace.mock.calls[0][0])).toBe(
      `/sales?shop=${SHOPEE_C.id}`,
    );
  });
});
