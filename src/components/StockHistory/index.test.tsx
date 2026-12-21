import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StockMovementView } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { StockHistory } from '.';

// The movement history of one item (T-72, spec m3-inventory "Movement history can be
// viewed", design Q4). Lines show newest first, filter by type, and an Admin can reverse a
// line with an opposite line. The stock figure never shows a negative number.

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const line = (overrides: Partial<StockMovementView>): StockMovementView => ({
  id: 'move-1',
  skuId: 'sku-1',
  movementType: 'receipt',
  quantity: 5,
  reasonCode: 'supplier_short',
  note: null,
  effectiveDate: '2026-12-01',
  reversesMovementId: null,
  createdBy: 'user-a',
  createdAt: '2026-12-01T03:00:00.000Z',
  ...overrides,
});

const history = [
  line({
    id: 'move-2',
    movementType: 'damage',
    quantity: -2,
    reasonCode: 'damaged_in_transit',
    effectiveDate: '2026-12-05',
  }),
  line({
    id: 'move-1',
    movementType: 'receipt',
    quantity: 5,
    effectiveDate: '2026-12-01',
  }),
];

const mockApi = (page: {
  shown: number;
  beyondStock: number;
  movements: StockMovementView[];
}) => {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST')
      return Response.json({ id: 'move-3' }, { status: 201 });
    return Response.json(page);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('StockHistory', () => {
  it('should show the stock figure and the lines newest first', async () => {
    mockApi({ shown: 3, beyondStock: 0, movements: history });

    renderWithIntl(
      <StockHistory skuId="sku-1" canReverse={false} version={0} />,
    );

    expect(await screen.findByText('Stock: 3')).toBeInTheDocument();
    const rows = screen.getAllByRole('row').slice(1);
    expect(within(rows[0]).getByText('Damage')).toBeInTheDocument();
    expect(within(rows[0]).getByText('-2')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Receipt')).toBeInTheDocument();
  });

  it('should warn of the amount sold beyond stock instead of a negative figure', async () => {
    mockApi({ shown: 0, beyondStock: 3, movements: [] });

    renderWithIntl(
      <StockHistory skuId="sku-1" canReverse={false} version={0} />,
    );

    expect(
      await screen.findByText('Sold 3 beyond stock, check the count'),
    ).toBeInTheDocument();
    expect(screen.getByText('Stock: 0')).toBeInTheDocument();
  });

  it('should show only the lines of the chosen type', async () => {
    const user = userEvent.setup();
    mockApi({ shown: 3, beyondStock: 0, movements: history });

    renderWithIntl(
      <StockHistory skuId="sku-1" canReverse={false} version={0} />,
    );
    await screen.findByText('Stock: 3');

    await user.click(screen.getByRole('combobox', { name: 'Type' }));
    await user.click(screen.getByRole('option', { name: 'Receipt' }));

    const rows = screen.getAllByRole('row').slice(1);
    expect(rows).toHaveLength(1);
    expect(within(rows[0]).getByText('Receipt')).toBeInTheDocument();
  });

  it('should show only the lines from the chosen date', async () => {
    mockApi({ shown: 3, beyondStock: 0, movements: history });

    renderWithIntl(
      <StockHistory skuId="sku-1" canReverse={false} version={0} />,
    );
    await screen.findByText('Stock: 3');

    fireEvent.change(screen.getByLabelText('From'), {
      target: { value: '2026-12-03' },
    });

    const rows = screen.getAllByRole('row').slice(1);
    expect(rows).toHaveLength(1);
    expect(within(rows[0]).getByText('Damage')).toBeInTheDocument();
  });

  it('should let an Admin reverse a line with a reason', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ shown: 3, beyondStock: 0, movements: history });

    renderWithIntl(<StockHistory skuId="sku-1" canReverse version={0} />);
    await screen.findByText('Stock: 3');

    const rows = screen.getAllByRole('row').slice(1);
    await user.click(within(rows[1]).getByRole('button', { name: 'Reverse' }));
    await user.click(screen.getByRole('combobox', { name: 'Reason' }));
    await user.click(screen.getByRole('option', { name: 'Lost or missing' }));
    await user.click(screen.getByRole('button', { name: 'Confirm reversal' }));

    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) =>
            url === '/api/stock-movements/move-1/reverse' &&
            (init as RequestInit)?.method === 'POST',
        ),
      ).toBe(true),
    );
  });

  it('should show the item name only together with its history', async () => {
    mockApi({ shown: 3, beyondStock: 0, movements: history });

    renderWithIntl(
      <StockHistory
        skuId="sku-1"
        canReverse={false}
        version={0}
        itemName="Ao so mi"
      />,
    );

    expect(screen.queryByRole('heading', { name: 'Ao so mi' })).toBeNull();
    expect(await screen.findByText('Stock: 3')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Ao so mi' }),
    ).toBeInTheDocument();
  });

  it('should show a history passed in without loading it again', () => {
    const fetchMock = mockApi({ shown: 3, beyondStock: 0, movements: history });

    renderWithIntl(
      <StockHistory
        skuId="sku-1"
        canReverse={false}
        version={0}
        itemName="Ao so mi"
        initialPage={{ shown: 3, beyondStock: 0, movements: history }}
      />,
    );

    expect(screen.getByText('Stock: 3')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Ao so mi' }),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('should not offer to reverse a line that is already reversed', async () => {
    mockApi({
      shown: 0,
      beyondStock: 0,
      movements: [
        line({
          id: 'move-3',
          movementType: 'damage',
          quantity: -5,
          reasonCode: 'other',
          note: 'Hoan phieu',
          reversesMovementId: 'move-1',
        }),
        line({ id: 'move-1', movementType: 'receipt', quantity: 5 }),
      ],
    });

    renderWithIntl(<StockHistory skuId="sku-1" canReverse version={0} />);
    await screen.findByText('Stock: 0');

    const rows = screen.getAllByRole('row').slice(1);
    expect(
      within(rows[1]).queryByRole('button', { name: 'Reverse' }),
    ).toBeNull();
  });

  it('should tell the owner to refresh its stock figure after a reversal', async () => {
    const user = userEvent.setup();
    mockApi({ shown: 3, beyondStock: 0, movements: history });
    const onReversed = vi.fn();

    renderWithIntl(
      <StockHistory
        skuId="sku-1"
        canReverse
        version={0}
        onReversed={onReversed}
      />,
    );
    await screen.findByText('Stock: 3');

    const rows = screen.getAllByRole('row').slice(1);
    await user.click(within(rows[1]).getByRole('button', { name: 'Reverse' }));
    await user.click(screen.getByRole('combobox', { name: 'Reason' }));
    await user.click(screen.getByRole('option', { name: 'Lost or missing' }));
    await user.click(screen.getByRole('button', { name: 'Confirm reversal' }));

    await waitFor(() => expect(onReversed).toHaveBeenCalledTimes(1));
  });
});
