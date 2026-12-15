import { cleanup, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PurchaseRecordView } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { ReceiveRecordForm } from '.';

// The "Received" step of a purchase record (T-79). The Admin corrects each quantity to what
// arrived and confirms; nothing is sent before the confirm. A received record is not edited.

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const RECORD_ID = '30000000-0000-4000-8000-000000000021';
const LINE_ID = '30000000-0000-4000-8000-000000000022';

const record = {
  id: RECORD_ID,
  number: 'PO-0001',
  status: 'waiting',
  supplierId: '30000000-0000-4000-8000-000000000023',
  supplierName: 'Xuong May Minh',
  orderDate: '2026-12-01',
  dueDate: null,
  depositAmount: 0,
  total: 250000,
  lines: [
    {
      lineId: LINE_ID,
      skuId: '30000000-0000-4000-8000-000000000024',
      itemCode: 'AO-01',
      quantity: 10,
      unitKind: 'stock',
      purchaseUnitName: null,
      conversionFactor: 1,
      stockQuantity: 10,
      unitPrice: 25000,
      lineTotal: 250000,
      trackingMode: 'quantity',
    },
  ],
  paymentStatus: 'not_paid',
  amountOwed: 250000,
  payments: [],
} as PurchaseRecordView;

const lotRecord = {
  ...record,
  lines: record.lines.map(line => ({ ...line, trackingMode: 'lot' as const })),
} as PurchaseRecordView;

const serialRecord = {
  ...record,
  lines: record.lines.map(line => ({
    ...line,
    quantity: 2,
    stockQuantity: 2,
    trackingMode: 'serial' as const,
  })),
} as PurchaseRecordView;

describe('ReceiveRecordForm', () => {
  it('should start each arrived quantity at the quantity ordered', () => {
    renderWithIntl(
      <ReceiveRecordForm
        record={record}
        onCancel={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    expect(screen.getByLabelText('Arrived: AO-01')).toHaveValue('10');
  });

  it('should confirm the arrived quantity and report the record saved', async () => {
    const onSaved = vi.fn();
    const fetchMock = mockFetch(Response.json({ id: RECORD_ID }));
    renderWithIntl(
      <ReceiveRecordForm
        record={record}
        onCancel={vi.fn()}
        onSaved={onSaved}
      />,
    );

    const arrived = screen.getByLabelText('Arrived: AO-01');
    await userEvent.clear(arrived);
    await userEvent.type(arrived, '8');
    await userEvent.click(
      screen.getByRole('button', { name: 'Confirm receipt' }),
    );

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`/api/purchase-records/${RECORD_ID}/receive`);
    expect(JSON.parse(init.body)).toEqual({
      lines: [
        {
          lineId: LINE_ID,
          receivedQuantity: 8,
          lotCode: null,
          expiryDate: null,
          serials: [],
        },
      ],
    });
    expect(onSaved).toHaveBeenCalledWith({ id: RECORD_ID });
  });

  it('should send the lot code and expiry date entered for a lot item', async () => {
    const fetchMock = mockFetch(Response.json({ id: RECORD_ID }));
    renderWithIntl(
      <ReceiveRecordForm
        record={lotRecord}
        onCancel={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    await userEvent.type(screen.getByLabelText('Lot code'), 'LOT-A1');
    fireEvent.change(screen.getByLabelText('Expiry date'), {
      target: { value: '2027-06-30' },
    });
    await userEvent.click(
      screen.getByRole('button', { name: 'Confirm receipt' }),
    );

    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(init.body)).toEqual({
      lines: [
        {
          lineId: LINE_ID,
          receivedQuantity: 10,
          lotCode: 'LOT-A1',
          expiryDate: '2027-06-30',
          serials: [],
        },
      ],
    });
  });

  it('should ask for a lot code and expiry date only on a lot item', () => {
    renderWithIntl(
      <ReceiveRecordForm
        record={record}
        onCancel={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    expect(screen.queryByLabelText('Lot code')).toBeNull();
    expect(screen.queryByLabelText('Expiry date')).toBeNull();
  });

  it('should refuse a quantity that is not a whole number and send nothing', async () => {
    const fetchMock = mockFetch(Response.json({ id: RECORD_ID }));
    renderWithIntl(
      <ReceiveRecordForm
        record={record}
        onCancel={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    const arrived = screen.getByLabelText('Arrived: AO-01');
    await userEvent.clear(arrived);
    await userEvent.type(arrived, '1.5');
    await userEvent.click(
      screen.getByRole('button', { name: 'Confirm receipt' }),
    );

    expect(
      screen.getByText('Check the quantities: whole numbers, 0 or more.'),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('should send the serials typed and the range for a serial item (T-136)', async () => {
    const fetchMock = mockFetch(Response.json({ id: RECORD_ID }));
    renderWithIntl(
      <ReceiveRecordForm
        record={serialRecord}
        onCancel={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    await userEvent.type(
      screen.getByLabelText('Serials, one per unit'),
      '860000000001',
    );
    await userEvent.type(
      screen.getByLabelText('First serial in range'),
      '860000000002',
    );
    await userEvent.type(
      screen.getByLabelText('Last serial in range'),
      '860000000002',
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Confirm receipt' }),
    );

    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(init.body).lines[0].serials).toEqual([
      '860000000001',
      '860000000002',
    ]);
  });

  it('should refuse a serial range that is not digits before sending', async () => {
    const fetchMock = mockFetch(Response.json({ id: RECORD_ID }));
    renderWithIntl(
      <ReceiveRecordForm
        record={serialRecord}
        onCancel={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    await userEvent.type(
      screen.getByLabelText('First serial in range'),
      'SN01',
    );
    await userEvent.type(screen.getByLabelText('Last serial in range'), 'SN02');
    await userEvent.click(
      screen.getByRole('button', { name: 'Confirm receipt' }),
    );

    expect(fetchMock).not.toHaveBeenCalled();
    expect(
      await screen.findByText(
        'Check the serials: letters, digits or dashes; a range of digits with the same length; at most 1,000 serials at once.',
      ),
    ).toBeTruthy();
  });
});
