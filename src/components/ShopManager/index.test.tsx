import { StrictMode } from 'react';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { ShopManager } from '.';
import type { ShopView } from '@/types';
import { toastStore } from '@/stores';
import { connectionStartPath } from '@/utils';

const refresh = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh, replace: vi.fn(), push: vi.fn() }),
}));

const hoaMaiTikTok: ShopView = {
  id: 'shop-1',
  name: 'Hoa Mai TikTok',
  platform: 'tiktok_shop',
  status: 'active',
  createdAt: '2026-12-03T10:00:00.000Z',
  connection: null,
  choices: [],
};

const hoaMaiShopee: ShopView = {
  id: 'shop-2',
  name: 'Hoa Mai Shopee',
  platform: 'shopee',
  status: 'active',
  createdAt: '2026-12-03T10:05:00.000Z',
  connection: null,
  choices: [],
};

const oldShop: ShopView = {
  id: 'shop-3',
  name: 'Cu Shop',
  platform: 'shopee',
  status: 'inactive',
  createdAt: '2026-11-01T10:00:00.000Z',
  connection: null,
  choices: [],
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

  describe('platform connections (T-31A)', () => {
    const connectedTikTok: ShopView = {
      ...hoaMaiTikTok,
      id: 'shop-4',
      name: 'Hoa Mai Live',
      connection: {
        status: 'connected',
        externalShopId: 'tiktok_shop-1',
        externalShopName: 'Mock shop 1',
        connectedAt: '2026-12-04T09:00:00.000Z',
        lastError: null,
        lastErrorAt: null,
      },
    };
    const expiredTikTok: ShopView = {
      ...hoaMaiTikTok,
      id: 'shop-5',
      name: 'Hoa Mai Expired',
      connection: {
        status: 'expired',
        externalShopId: 'tiktok_shop-1',
        externalShopName: 'Mock shop 1',
        connectedAt: '2026-12-01T09:00:00.000Z',
        lastError: 'authorization_ended',
        lastErrorAt: '2026-12-04T09:00:00.000Z',
      },
    };

    it('should link Connect to the start of the authorization for a TikTok Shop with no connection', () => {
      renderWithIntl(
        <ShopManager initialShops={[hoaMaiTikTok]} isConnectionAvailable />,
      );

      expect(
        rowOf('Hoa Mai TikTok').getByRole('link', { name: 'Connect' }),
      ).toHaveAttribute('href', connectionStartPath('shop-1'));
    });

    it('should offer Reconnect on an expired connection and show its cause', () => {
      renderWithIntl(
        <ShopManager initialShops={[expiredTikTok]} isConnectionAvailable />,
      );

      expect(
        rowOf('Hoa Mai Expired').getByRole('link', { name: 'Reconnect' }),
      ).toBeInTheDocument();
      expect(
        rowOf('Hoa Mai Expired').getByText(
          'The authorization ended; reconnect the shop',
        ),
      ).toBeInTheDocument();
    });

    it('should disable Connect with the note "not available yet" when no platform is configured', () => {
      renderWithIntl(<ShopManager initialShops={[hoaMaiTikTok]} />);

      expect(
        rowOf('Hoa Mai TikTok').getByRole('button', { name: 'Connect' }),
      ).toBeDisabled();
      expect(
        rowOf('Hoa Mai TikTok').getByText('Not available yet'),
      ).toBeInTheDocument();
    });

    it('should link Connect to the start of the authorization for a Shopee shop with no connection (T-32A)', () => {
      renderWithIntl(
        <ShopManager initialShops={[hoaMaiShopee]} isConnectionAvailable />,
      );

      expect(
        rowOf('Hoa Mai Shopee').getByRole('link', { name: 'Connect' }),
      ).toHaveAttribute('href', connectionStartPath('shop-2'));
    });

    it('should offer Reconnect on an expired Shopee connection (T-32A)', () => {
      const expiredShopee: ShopView = {
        ...hoaMaiShopee,
        id: 'shop-6',
        name: 'Hoa Mai Shopee Expired',
        connection: {
          status: 'expired',
          externalShopId: 'shopee-1',
          externalShopName: 'Mock shop 1',
          connectedAt: '2026-12-01T09:00:00.000Z',
          lastError: 'authorization_ended',
          lastErrorAt: '2026-12-04T09:00:00.000Z',
        },
      };
      renderWithIntl(
        <ShopManager initialShops={[expiredShopee]} isConnectionAvailable />,
      );

      expect(
        rowOf('Hoa Mai Shopee Expired').getByRole('link', {
          name: 'Reconnect',
        }),
      ).toHaveAttribute('href', connectionStartPath('shop-6'));
    });

    it('should disable Connect for a Shopee shop when no platform is configured (T-32A)', () => {
      renderWithIntl(<ShopManager initialShops={[hoaMaiShopee]} />);

      expect(
        rowOf('Hoa Mai Shopee').getByRole('button', { name: 'Connect' }),
      ).toBeDisabled();
    });

    it('should ask for confirmation before disconnecting, then show the shop as disconnected', async () => {
      const user = userEvent.setup();
      const fetchMock = mockFetch(
        Response.json({
          ...connectedTikTok,
          connection: { ...connectedTikTok.connection, status: 'disconnected' },
        }),
      );
      renderWithIntl(
        <ShopManager initialShops={[connectedTikTok]} isConnectionAvailable />,
      );

      await user.click(
        rowOf('Hoa Mai Live').getByRole('button', { name: 'Disconnect' }),
      );
      expect(
        await screen.findByRole('heading', {
          name: 'Disconnect Hoa Mai Live?',
        }),
      ).toBeInTheDocument();
      expect(fetchMock).not.toHaveBeenCalled();

      const dialog = screen.getByRole('dialog');
      await user.click(
        within(dialog).getByRole('button', { name: 'Disconnect' }),
      );
      await waitFor(() =>
        expect(
          rowOf('Hoa Mai Live').getByText('Disconnected'),
        ).toBeInTheDocument(),
      );
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/shops/shop-4/connection/disconnect',
        expect.objectContaining({ method: 'POST' }),
      );
    });

    it('should show a success toast when a connection returned to the app', async () => {
      const add = vi.spyOn(toastStore, 'add');
      renderWithIntl(
        <ShopManager
          initialShops={[hoaMaiTikTok]}
          isConnectionAvailable
          notice={{ kind: 'connected', shopName: 'Hoa Mai TikTok' }}
        />,
      );

      await waitFor(() =>
        expect(add).toHaveBeenCalledWith(
          expect.objectContaining({
            message: 'Connected Hoa Mai TikTok',
            variant: 'success',
          }),
        ),
      );
    });

    it('should show a notice toast once, even when React runs the effect twice', async () => {
      const add = vi.spyOn(toastStore, 'add');
      renderWithIntl(
        <StrictMode>
          <ShopManager
            initialShops={[hoaMaiTikTok]}
            isConnectionAvailable
            notice={{ kind: 'expired' }}
          />
        </StrictMode>,
      );

      await waitFor(() => expect(add).toHaveBeenCalled());
      expect(add).toHaveBeenCalledTimes(1);
    });

    it('should open the picker by itself after a returned authorization with several shops', async () => {
      const choosing: ShopView = {
        ...hoaMaiTikTok,
        choices: [
          { externalShopId: 'tiktok_shop-1', externalShopName: 'Mock shop 1' },
          { externalShopId: 'tiktok_shop-2', externalShopName: 'Mock shop 2' },
        ],
      };
      renderWithIntl(
        <ShopManager
          initialShops={[choosing]}
          isConnectionAvailable
          notice={{
            kind: 'choose',
            shopId: choosing.id,
            shopName: choosing.name,
          }}
        />,
      );

      expect(
        await screen.findByRole('heading', {
          name: 'Choose the shop to connect',
        }),
      ).toBeInTheDocument();
    });

    it('should show the picker when a returned authorization has several platform shops', () => {
      renderWithIntl(
        <ShopManager
          initialShops={[
            {
              ...hoaMaiTikTok,
              choices: [
                {
                  externalShopId: 'tiktok_shop-1',
                  externalShopName: 'Mock shop 1',
                },
                {
                  externalShopId: 'tiktok_shop-2',
                  externalShopName: 'Mock shop 2',
                },
              ],
            },
          ]}
          isConnectionAvailable
        />,
      );

      expect(
        rowOf('Hoa Mai TikTok').getByRole('button', { name: 'Choose shop' }),
      ).toBeInTheDocument();
    });
  });

  describe('connection status per shop (T-36)', () => {
    const connectedLive: ShopView = {
      ...hoaMaiTikTok,
      id: 'shop-7',
      name: 'Hoa Mai Live',
      connection: {
        status: 'connected',
        externalShopId: 'tiktok_shop-1',
        externalShopName: 'Mock shop 1',
        connectedAt: '2026-12-04T09:00:00.000Z',
        lastError: null,
        lastErrorAt: null,
      },
    };
    const expiredShop: ShopView = {
      ...hoaMaiTikTok,
      id: 'shop-8',
      name: 'Hoa Mai Expired',
      connection: {
        status: 'expired',
        externalShopId: 'tiktok_shop-1',
        externalShopName: 'Mock shop 1',
        connectedAt: '2026-12-01T09:00:00.000Z',
        lastError: 'authorization_ended',
        lastErrorAt: '2026-12-04T09:00:00.000Z',
      },
    };

    it('should show the status as a badge, with the connected-since date', () => {
      renderWithIntl(
        <ShopManager initialShops={[connectedLive]} isConnectionAvailable />,
      );

      expect(rowOf('Hoa Mai Live').getByText('Connected')).toBeInTheDocument();
      expect(
        rowOf('Hoa Mai Live').getByText('Connected since Dec 4, 2026'),
      ).toBeInTheDocument();
    });

    it('should show the last sync as not available yet, since sync ships in M9', () => {
      renderWithIntl(
        <ShopManager initialShops={[connectedLive, expiredShop]} />,
      );

      expect(
        rowOf('Hoa Mai Live').getByText('Last sync: not available yet'),
      ).toBeInTheDocument();
      expect(
        rowOf('Hoa Mai Expired').getByText('Last sync: not available yet'),
      ).toBeInTheDocument();
    });

    it('should show the expired status and the day its error happened', () => {
      renderWithIntl(
        <ShopManager initialShops={[expiredShop]} isConnectionAvailable />,
      );

      expect(rowOf('Hoa Mai Expired').getByText('Expired')).toBeInTheDocument();
      expect(
        rowOf('Hoa Mai Expired').getByText('Failed on Dec 4, 2026'),
      ).toBeInTheDocument();
    });

    it('should show Reconnect, disabled with the not-available note, when no platform is configured', () => {
      renderWithIntl(<ShopManager initialShops={[expiredShop]} />);

      expect(
        rowOf('Hoa Mai Expired').getByRole('button', { name: 'Reconnect' }),
      ).toBeDisabled();
      expect(
        rowOf('Hoa Mai Expired').getByText('Not available yet'),
      ).toBeInTheDocument();
    });

    it('should refresh the page after a status change, so the connection notice follows it', async () => {
      mockFetch(Response.json({ ...hoaMaiTikTok, status: 'inactive' }));
      const user = userEvent.setup();
      renderWithIntl(<ShopManager initialShops={[hoaMaiTikTok]} />);

      await user.click(rowOf('Hoa Mai TikTok').getByRole('switch'));
      await user.click(screen.getByRole('button', { name: 'Deactivate' }));

      await waitFor(() => expect(refresh).toHaveBeenCalled());
    });

    it('should show an error row with its cause and a Reconnect link when a platform is configured', () => {
      const failed: ShopView = {
        ...hoaMaiTikTok,
        id: 'shop-9',
        name: 'Hoa Mai Failed',
        connection: {
          status: 'error',
          externalShopId: 'tiktok_shop-1',
          externalShopName: 'Mock shop 1',
          connectedAt: '2026-12-01T09:00:00.000Z',
          lastError: 'renewal_failed',
          lastErrorAt: '2026-12-04T09:00:00.000Z',
        },
      };
      renderWithIntl(
        <ShopManager initialShops={[failed]} isConnectionAvailable />,
      );

      expect(rowOf('Hoa Mai Failed').getByText('Error')).toBeInTheDocument();
      expect(
        rowOf('Hoa Mai Failed').getByText(
          'The renewal failed; TopTop will try again',
        ),
      ).toBeInTheDocument();
      expect(
        rowOf('Hoa Mai Failed').getByRole('link', { name: 'Reconnect' }),
      ).toHaveAttribute('href', connectionStartPath('shop-9'));
    });

    it.each([
      [
        'renewal_refused',
        'The platform refused the renewal; reconnect the shop',
      ],
      ['renewal_failed', 'The renewal failed; TopTop will try again'],
      ['authorization_ended', 'The authorization ended; reconnect the shop'],
      [
        'token_unreadable',
        'The saved connection cannot be read; reconnect the shop',
      ],
    ] as const)(
      'should show the plain cause sentence for %s, never a raw platform message',
      (lastError, sentence) => {
        renderWithIntl(
          <ShopManager
            initialShops={[
              {
                ...hoaMaiTikTok,
                id: 'shop-10',
                name: 'Hoa Mai Cause',
                connection: {
                  status: 'error',
                  externalShopId: 'tiktok_shop-1',
                  externalShopName: 'Mock shop 1',
                  connectedAt: null,
                  lastError,
                  lastErrorAt: null,
                },
              },
            ]}
            isConnectionAvailable
          />,
        );

        expect(rowOf('Hoa Mai Cause').getByText(sentence)).toBeInTheDocument();
      },
    );
  });
});
