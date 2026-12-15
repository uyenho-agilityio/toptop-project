import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { WaitingSerials } from '.';

// The Inventory tab's list of order lines still missing serials (T-136, Q-TRK-5). Packing
// links the serials here; the stock of an order deducts only once its serials are in.

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ORDER_LINE_ID = '7c1f5f0e-1d2a-4b8c-9e3f-000000000050';
const SKU_ID = '7c1f5f0e-1d2a-4b8c-9e3f-000000000051';

const waitingLines = {
  lines: [
    {
      orderLineId: ORDER_LINE_ID,
      skuId: SKU_ID,
      orderNumber: 'ORD-1001',
      productName: 'Dien thoai A',
      skuCode: 'PHONE-A',
      unassigned: 2,
    },
  ],
  units: 2,
};

describe('WaitingSerials', () => {
  it('should list the order lines waiting for serials and how many units are missing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json(waitingLines)),
    );

    renderWithIntl(<WaitingSerials />);

    expect(await screen.findByText('ORD-1001')).toBeTruthy();
    expect(screen.getByText('Missing: 2')).toBeTruthy();
    expect(screen.getByText(/2 units waiting for serials/)).toBeTruthy();
  });

  it('should save the pasted serials for the order line', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json(waitingLines))
      .mockResolvedValueOnce(Response.json({ id: ORDER_LINE_ID, assigned: 2 }))
      .mockResolvedValueOnce(Response.json({ lines: [], units: 0 }));
    vi.stubGlobal('fetch', fetchMock);
    renderWithIntl(<WaitingSerials />);
    await screen.findByText('ORD-1001');

    await userEvent.click(
      screen.getByRole('button', { name: 'Enter serials' }),
    );
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Serials, one per unit' }),
      '860000000001{enter}860000000002',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save serials' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe(`/api/order-lines/${ORDER_LINE_ID}/serials`);
    expect(JSON.parse(init.body).serials).toEqual([
      '860000000001',
      '860000000002',
    ]);
  });

  it('should not send more serials than the units missing', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json(waitingLines));
    vi.stubGlobal('fetch', fetchMock);
    renderWithIntl(<WaitingSerials />);
    await screen.findByText('ORD-1001');

    await userEvent.click(
      screen.getByRole('button', { name: 'Enter serials' }),
    );
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Serials, one per unit' }),
      '1{enter}2{enter}3',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save serials' }));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(
      screen.getByText(
        'Enter between 1 and 2 serials, each a letter, digit or dash, with no repeats.',
      ),
    ).toBeTruthy();
  });
});
