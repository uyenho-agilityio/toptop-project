import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { LotSplitDialog } from '.';

// Splitting the stock on hand into lots (T-67, spec m3-inventory Q-TRK-4, design Q8). The
// lots must add up to the stock on hand before Save is enabled.

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const mockPost = (response: Response) => {
  const fetchMock = vi.fn<
    (url: string, init?: RequestInit) => Promise<Response>
  >(async () => response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const renderDialog = (stockOnHand = 10, onSaved = vi.fn()) =>
  renderWithIntl(
    <LotSplitDialog
      isOpen
      skuId="sku-1"
      stockOnHand={stockOnHand}
      onOpenChange={vi.fn()}
      onSaved={onSaved}
    />,
  );

describe('LotSplitDialog', () => {
  it('should show the stock on hand that the lots must add up to', () => {
    renderDialog(10);

    expect(screen.getByText('Stock on hand: 10')).toBeInTheDocument();
  });

  it('should keep Save disabled until the lots add up to the stock on hand', async () => {
    const user = userEvent.setup();
    renderDialog(10);

    fireEvent.change(screen.getByLabelText('Expiry date'), {
      target: { value: '2027-06-30' },
    });
    await user.type(screen.getByLabelText('Quantity'), '4');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Add lot' }));
    fireEvent.change(screen.getAllByLabelText('Expiry date')[1], {
      target: { value: '2027-03-31' },
    });
    await user.type(screen.getAllByLabelText('Quantity')[1], '6');

    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('should post the lots and report the save', async () => {
    const user = userEvent.setup();
    const fetchMock = mockPost(
      new Response(
        JSON.stringify([
          {
            id: 'lot-1',
            lotCode: 'LOT-A',
            expiresOn: '2027-06-30',
            quantity: 10,
          },
        ]),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    const onSaved = vi.fn();
    renderDialog(10, onSaved);

    await user.type(screen.getByLabelText('Lot code'), 'LOT-A');
    fireEvent.change(screen.getByLabelText('Expiry date'), {
      target: { value: '2027-06-30' },
    });
    await user.type(screen.getByLabelText('Quantity'), '10');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(fetchMock.mock.calls[0][0]).toBe('/api/inventory-items/sku-1/lots');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      lots: [{ lotCode: 'LOT-A', expiresOn: '2027-06-30', quantity: 10 }],
    });
  });
});
