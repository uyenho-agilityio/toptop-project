import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { SerialLookup } from '.';

// The serial box on the inventory page (T-136, Q-TRK-5). It shows where one serial came from,
// when, and which order sold it; a serial the Business does not hold says so.

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('SerialLookup', () => {
  it('should show the product, the receipt day and the order that sold the unit', async () => {
    mockFetch(
      Response.json({
        serial: '860000000001',
        status: 'sold',
        productName: 'Dien thoai A',
        receivedOn: '2026-12-10',
        soldOn: '2026-12-14',
        orderNumber: 'ORD-1001',
        orderLineId: '00000000-0000-4000-8000-0000000000c2',
      }),
    );
    renderWithIntl(<SerialLookup />);

    await userEvent.type(
      screen.getByRole('textbox', { name: 'Serial or IMEI' }),
      '860000000001',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Look up' }));

    expect(await screen.findByText('Dien thoai A')).toBeTruthy();
    expect(screen.getByText('2026-12-10')).toBeTruthy();
    expect(screen.getByText('ORD-1001')).toBeTruthy();
  });

  it('should say when the Business holds no such serial', async () => {
    mockFetch(
      Response.json(
        { error: 'Serial not found in this Business' },
        { status: 404 },
      ),
    );
    renderWithIntl(<SerialLookup />);

    await userEvent.type(
      screen.getByRole('textbox', { name: 'Serial or IMEI' }),
      '999',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Look up' }));

    expect(
      await screen.findByText('Serial not found in this Business'),
    ).toBeTruthy();
  });

  it('should not send a lookup for an empty box', async () => {
    const fetchMock = mockFetch(Response.json({}));
    renderWithIntl(<SerialLookup />);

    await userEvent.click(screen.getByRole('button', { name: 'Look up' }));

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
