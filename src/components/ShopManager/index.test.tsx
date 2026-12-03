import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { ShopManager } from '.';
import type { ShopView } from '@/types';

const hoaMaiTikTok: ShopView = {
  id: 'shop-1',
  name: 'Hoa Mai TikTok',
  platform: 'tiktok_shop',
  status: 'active',
  createdAt: '2026-12-03T10:00:00.000Z',
};

const hoaMaiShopee: ShopView = {
  id: 'shop-2',
  name: 'Hoa Mai Shopee',
  platform: 'shopee',
  status: 'active',
  createdAt: '2026-12-03T10:05:00.000Z',
};

const oldShop: ShopView = {
  id: 'shop-3',
  name: 'Cu Shop',
  platform: 'shopee',
  status: 'inactive',
  createdAt: '2026-11-01T10:00:00.000Z',
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const rowOf = (name: string) => {
  const row = screen.getByText(name).closest('li');
  if (!row) throw new Error(`no row for ${name}`);
  return within(row);
};

describe('ShopManager', () => {
  it('should list the active shops first, then the inactive ones, with their platform and status', () => {
    renderWithIntl(
      <ShopManager initialShops={[oldShop, hoaMaiTikTok, hoaMaiShopee]} />,
    );

    const names = screen
      .getAllByRole('listitem')
      .map(item => item.textContent ?? '');
    expect(names[0]).toContain('Hoa Mai Shopee');
    expect(names[1]).toContain('Hoa Mai TikTok');
    expect(names[2]).toContain('Cu Shop');
    expect(names[1]).toContain('TikTok Shop');
    expect(rowOf('Cu Shop').getByRole('switch')).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  it('should show an empty state and the add action when there are no shops', () => {
    renderWithIntl(<ShopManager initialShops={[]} />);

    expect(
      screen.getByText('No shops yet. Add the shop you sell from to start.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Add shop' }),
    ).toBeInTheDocument();
  });

  it('should offer no delete action on any shop, since shops are never deleted', () => {
    renderWithIntl(<ShopManager initialShops={[hoaMaiTikTok, oldShop]} />);

    expect(screen.queryByRole('button', { name: /delete|remove/i })).toBeNull();
  });

  it('should ask for confirmation before deactivating and say what changes', async () => {
    const fetchMock = mockFetch(Response.json({}));
    const user = userEvent.setup();
    renderWithIntl(<ShopManager initialShops={[hoaMaiTikTok]} />);

    await user.click(rowOf('Hoa Mai TikTok').getByRole('switch'));

    expect(
      screen.getByRole('heading', { name: 'Deactivate Hoa Mai TikTok?' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/leaves the filters, imports and every number/),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('should deactivate the shop after confirmation and move it to the inactive group', async () => {
    const deactivated = { ...hoaMaiTikTok, status: 'inactive' };
    const fetchMock = mockFetch(Response.json(deactivated));
    const user = userEvent.setup();
    renderWithIntl(<ShopManager initialShops={[hoaMaiTikTok, hoaMaiShopee]} />);

    await user.click(rowOf('Hoa Mai TikTok').getByRole('switch'));
    await user.click(screen.getByRole('button', { name: 'Deactivate' }));

    await waitFor(() =>
      expect(rowOf('Hoa Mai TikTok').getByRole('switch')).toHaveAttribute(
        'aria-checked',
        'false',
      ),
    );
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/shops/shop-1');
    expect(JSON.parse(init.body)).toEqual({ status: 'inactive' });
    const names = screen
      .getAllByRole('listitem')
      .map(item => item.textContent ?? '');
    expect(names[0]).toContain('Hoa Mai Shopee');
  });

  it('should reactivate an inactive shop after confirmation', async () => {
    const reactivated = { ...oldShop, status: 'active' };
    const fetchMock = mockFetch(Response.json(reactivated));
    const user = userEvent.setup();
    renderWithIntl(<ShopManager initialShops={[oldShop]} />);

    await user.click(rowOf('Cu Shop').getByRole('switch'));
    await user.click(screen.getByRole('button', { name: 'Reactivate' }));

    await waitFor(() =>
      expect(rowOf('Cu Shop').getByRole('switch')).toHaveAttribute(
        'aria-checked',
        'true',
      ),
    );
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      status: 'active',
    });
  });

  it('should open the rename dialog from the shop row', async () => {
    const user = userEvent.setup();
    renderWithIntl(<ShopManager initialShops={[hoaMaiTikTok]} />);

    await user.click(
      rowOf('Hoa Mai TikTok').getByRole('button', { name: 'Rename' }),
    );

    expect(
      screen.getByRole('heading', { name: 'Rename shop' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Shop name')).toHaveValue('Hoa Mai TikTok');
  });
});
