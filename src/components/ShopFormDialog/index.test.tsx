import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { ShopFormDialog } from '.';
import type { ShopView } from '@/types';

const hoaMaiTikTok: ShopView = {
  id: 'shop-1',
  name: 'Hoa Mai TikTok',
  platform: 'tiktok_shop',
  status: 'active',
  createdAt: '2026-12-03T10:00:00.000Z',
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

type DialogProps = ComponentProps<typeof ShopFormDialog>;

const renderDialog = (overrides: Partial<DialogProps> = {}) => {
  const onSaved = vi.fn();
  const onOpenChange = vi.fn();
  renderWithIntl(
    <ShopFormDialog
      isOpen
      mode="add"
      shop={null}
      onSaved={onSaved}
      onOpenChange={onOpenChange}
      {...overrides}
    />,
  );
  return { onSaved, onOpenChange };
};

describe('ShopFormDialog', () => {
  it('should offer both platforms when a shop is added', () => {
    renderDialog();

    expect(screen.getByRole('button', { name: 'TikTok Shop' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Shopee' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('should show the platform as fixed text, with no choice, when a shop is renamed', () => {
    renderDialog({ mode: 'rename', shop: hoaMaiTikTok });

    expect(screen.queryByRole('button', { name: 'Shopee' })).toBeNull();
    expect(
      screen.getByText('The platform cannot change after the shop is added.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Shop name')).toHaveValue('Hoa Mai TikTok');
  });

  it('should refuse an empty name and send nothing to the server', async () => {
    const fetchMock = mockFetch(Response.json({}, { status: 201 }));
    const user = userEvent.setup();
    renderDialog();

    await user.click(screen.getByRole('button', { name: 'Add shop' }));

    expect(
      screen.getByText('Enter a name of 1 to 80 characters.'),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('should add the shop on the chosen platform and report it', async () => {
    const created = {
      ...hoaMaiTikTok,
      id: 'shop-9',
      platform: 'shopee',
      name: 'Hoa Mai Shopee',
    };
    const fetchMock = mockFetch(Response.json(created, { status: 201 }));
    const user = userEvent.setup();
    const { onSaved } = renderDialog();

    await user.click(screen.getByRole('button', { name: 'Shopee' }));
    await user.type(screen.getByLabelText('Shop name'), 'Hoa Mai Shopee');
    await user.click(screen.getByRole('button', { name: 'Add shop' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(created));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/shops');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      name: 'Hoa Mai Shopee',
      platform: 'shopee',
    });
  });

  it('should show that another shop already uses the name (409)', async () => {
    mockFetch(new Response('{}', { status: 409 }));
    const user = userEvent.setup();
    const { onSaved } = renderDialog();

    await user.type(screen.getByLabelText('Shop name'), 'hoa mai tiktok');
    await user.click(screen.getByRole('button', { name: 'Add shop' }));

    expect(
      await screen.findByText(
        'Another shop in this Business already uses this name.',
      ),
    ).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('should rename the shop through PATCH and keep its platform', async () => {
    const renamed = { ...hoaMaiTikTok, name: 'Hoa Mai Main' };
    const fetchMock = mockFetch(Response.json(renamed));
    const user = userEvent.setup();
    const { onSaved } = renderDialog({ mode: 'rename', shop: hoaMaiTikTok });

    const input = screen.getByLabelText('Shop name');
    await user.clear(input);
    await user.type(input, 'Hoa Mai Main');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(renamed));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/shops/shop-1');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body)).toEqual({ name: 'Hoa Mai Main' });
  });
});
