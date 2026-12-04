import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { ConnectionChooser } from '.';
import type { ShopView } from '@/types';

// Picking one platform shop of a returned list (T-31A, Q-CON-5).

const shop: ShopView = {
  id: 'shop-1',
  name: 'Hoa Mai TikTok',
  platform: 'tiktok_shop',
  status: 'active',
  createdAt: '2026-12-03T10:00:00.000Z',
  connection: null,
  choices: [
    { externalShopId: 'tiktok_shop-1', externalShopName: 'Mock shop 1' },
    { externalShopId: 'tiktok_shop-2', externalShopName: 'Mock shop 2' },
  ],
};

const connected: ShopView = {
  ...shop,
  connection: {
    status: 'connected',
    externalShopId: 'tiktok_shop-2',
    externalShopName: 'Mock shop 2',
    connectedAt: '2026-12-04T09:00:00.000Z',
    lastError: null,
    lastErrorAt: null,
  },
  choices: [],
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ConnectionChooser', () => {
  it('should list the platform shops offered and keep the connect action off until one is picked', () => {
    renderWithIntl(
      <ConnectionChooser
        shop={shop}
        isOpen
        onOpenChange={() => undefined}
        onChosen={() => undefined}
      />,
    );

    expect(
      screen.getByRole('radio', { name: 'Mock shop 1' }),
    ).not.toBeChecked();
    expect(
      screen.getByRole('radio', { name: 'Mock shop 2' }),
    ).not.toBeChecked();
    expect(
      screen.getByRole('button', { name: 'Connect this shop' }),
    ).toBeDisabled();
  });

  it('should send the picked platform shop and report the connected shop', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(Response.json(connected));
    vi.stubGlobal('fetch', fetchMock);
    const onChosen = vi.fn();
    renderWithIntl(
      <ConnectionChooser
        shop={shop}
        isOpen
        onOpenChange={() => undefined}
        onChosen={onChosen}
      />,
    );

    await user.click(screen.getByRole('radio', { name: 'Mock shop 2' }));
    await user.click(screen.getByRole('button', { name: 'Connect this shop' }));

    await waitFor(() => expect(onChosen).toHaveBeenCalledWith(connected));
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/shops/shop-1/connection/choose',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ externalShopId: 'tiktok_shop-2' }),
      }),
    );
  });

  it('should show a message when the choice could not be saved', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('{}', { status: 409 })),
    );
    renderWithIntl(
      <ConnectionChooser
        shop={shop}
        isOpen
        onOpenChange={() => undefined}
        onChosen={() => undefined}
      />,
    );

    await user.click(screen.getByRole('radio', { name: 'Mock shop 1' }));
    await user.click(screen.getByRole('button', { name: 'Connect this shop' }));

    const alert = await screen.findByRole('alert');
    expect(
      within(alert).getByText('Could not connect the shop. Try again.'),
    ).toBeInTheDocument();
  });
});
