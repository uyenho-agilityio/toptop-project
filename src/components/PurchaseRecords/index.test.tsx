import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  PurchaseItemOption,
  PurchaseRecordListPage,
  SupplierView,
} from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { PurchaseRecords } from '.';
import { Dialog, DialogContent } from '@/components/ui';
import { PurchaseRecordForm } from './PurchaseRecordForm';

// The Purchase records section of the Suppliers tab (T-77). The Admin adds, edits and
// cancels; a User with the Suppliers permission only sees the list. Nothing is sent
// before the Admin confirms (Q-PUR-1 and the confirmation rule of the ticket).

vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const minh: SupplierView = {
  id: '10000000-0000-4000-8000-000000000001',
  name: 'Xuong May Minh',
  contactPerson: null,
  phone: null,
  email: null,
  address: null,
  notes: null,
  leadTimeDays: null,
  creditDays: 30,
  status: 'active',
};

const kho: SupplierView = {
  ...minh,
  id: '10000000-0000-4000-8000-000000000002',
  name: 'Kho Bac',
  creditDays: null,
};

const shirt: PurchaseItemOption = {
  skuId: '20000000-0000-4000-8000-000000000001',
  code: 'AO-01',
  name: 'Ao so mi',
  unit: 'cai',
  purchaseUnit: { name: 'box', factor: 12 },
};

const pants: PurchaseItemOption = {
  skuId: '20000000-0000-4000-8000-000000000002',
  code: 'QU-01',
  name: 'Quan tay',
  unit: 'cai',
  purchaseUnit: null,
};

const page: PurchaseRecordListPage = {
  records: [
    {
      id: '30000000-0000-4000-8000-000000000001',
      number: 'PO-0001',
      status: 'waiting',
      supplierId: '10000000-0000-4000-8000-000000000001',
      supplierName: 'Xuong May Minh',
      orderDate: '2026-12-01',
      dueDate: '2026-12-31',
      depositAmount: 50000,
      total: 850000,
      lines: [],
      paymentStatus: 'partly_paid',
      amountOwed: 800000,
      payments: [],
    },
  ],
  // The shirt's main supplier is Kho Bac.
  mainSuppliers: {
    '20000000-0000-4000-8000-000000000001':
      '10000000-0000-4000-8000-000000000002',
  },
};

const renderSection = (canEdit: boolean) =>
  renderWithIntl(
    <PurchaseRecords
      page={page}
      suppliers={[minh, kho]}
      items={[shirt, pants]}
      canEdit={canEdit}
    />,
  );

describe('PurchaseRecords list', () => {
  it('should list each record with its number, supplier, total and status', () => {
    renderSection(true);

    expect(screen.getByText('PO-0001')).toBeInTheDocument();
    expect(screen.getByText(/Xuong May Minh/)).toBeInTheDocument();
    expect(screen.getByText('850,000 ₫')).toBeInTheDocument();
    expect(screen.getByText('Waiting for delivery')).toBeInTheDocument();
  });

  it('should hide adding and editing from a User who only has the Suppliers permission', () => {
    renderSection(false);

    expect(
      screen.queryByRole('button', { name: 'New purchase' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Edit' }),
    ).not.toBeInTheDocument();
  });
});

describe('PurchaseRecords actions', () => {
  it('should offer edit and cancel only on a waiting record', () => {
    const cancelled = {
      ...page.records[0],
      id: '30000000-0000-4000-8000-000000000002',
      number: 'PO-0002',
      status: 'cancelled' as const,
    };
    renderWithIntl(
      <PurchaseRecords
        page={{ ...page, records: [...page.records, cancelled] }}
        suppliers={[minh, kho]}
        items={[shirt, pants]}
        canEdit
      />,
    );

    expect(screen.getAllByRole('button', { name: 'Edit' })).toHaveLength(1);
    expect(
      screen.getAllByRole('button', { name: 'Cancel purchase' }),
    ).toHaveLength(1);
    expect(screen.getByText('Cancelled')).toBeInTheDocument();
  });
});

describe('PurchaseRecords form', () => {
  it('should send nothing before the Admin confirms the purchase', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(
      Response.json(
        { ...page.records[0], id: 'record-2', number: 'PO-0002' },
        {
          status: 201,
        },
      ),
    );
    renderSection(true);

    await user.click(screen.getByRole('button', { name: 'New purchase' }));
    await user.click(screen.getByRole('combobox', { name: 'Item 1' }));
    await user.click(screen.getByRole('option', { name: 'AO-01 · Ao so mi' }));
    await user.type(screen.getByLabelText('Quantity 1'), '10');
    await user.type(screen.getByLabelText('Unit price 1'), '25000');
    await user.click(screen.getByRole('button', { name: 'Review' }));

    expect(screen.getByText('Check the purchase')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/purchase-records');
    expect(init.method).toBe('POST');
  });

  it('should group the deposit and unit price, and send them as plain numbers', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(
      Response.json(
        { ...page.records[0], id: 'record-2', number: 'PO-0002' },
        { status: 201 },
      ),
    );
    renderSection(true);

    await user.click(screen.getByRole('button', { name: 'New purchase' }));
    await user.click(screen.getByRole('combobox', { name: 'Item 1' }));
    await user.click(screen.getByRole('option', { name: 'AO-01 · Ao so mi' }));
    await user.type(screen.getByLabelText('Quantity 1'), '10');
    await user.type(screen.getByLabelText('Unit price 1'), '25000');
    await user.type(screen.getByLabelText('Deposit paid'), '50000');

    expect(screen.getByLabelText('Unit price 1')).toHaveValue('25,000');
    expect(screen.getByLabelText('Deposit paid')).toHaveValue('50,000');

    await user.click(screen.getByRole('button', { name: 'Review' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.depositAmount).toBe(50000);
    expect(body.lines[0].unitPrice).toBe(25000);
  });

  it('should pre-fill the supplier with the main supplier of the chosen item', async () => {
    const user = userEvent.setup();
    renderSection(true);

    await user.click(screen.getByRole('button', { name: 'New purchase' }));
    await user.click(screen.getByRole('combobox', { name: 'Item 1' }));
    await user.click(screen.getByRole('option', { name: 'AO-01 · Ao so mi' }));

    expect(
      screen.getByRole('combobox', { name: 'Supplier' }),
    ).toHaveTextContent('Kho Bac');
  });

  it('should fill the due date from the supplier credit days, counted from the order date', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-01T09:00:00+07:00'));
    const user = userEvent.setup();
    renderSection(true);

    await user.click(screen.getByRole('button', { name: 'New purchase' }));
    await user.click(screen.getByRole('combobox', { name: 'Supplier' }));
    await user.click(screen.getByRole('option', { name: 'Xuong May Minh' }));

    // 1 December plus 30 credit days is 31 December.
    expect(screen.getByLabelText('Order date')).toHaveValue('2026-12-01');
    expect(screen.getByLabelText('Due date')).toHaveValue('2026-12-31');
  });
});

// A waiting record with one payment of 300,000 (so 500,000 is still owed), and one more
// payment cancelled with its reason.
const paidPage: PurchaseRecordListPage = {
  ...page,
  records: [
    {
      ...page.records[0],
      paymentStatus: 'partly_paid',
      amountOwed: 500000,
      payments: [
        {
          id: '30000000-0000-4000-8000-000000000011',
          amount: 300000,
          paidOn: '2026-12-05',
          source: 'bank_transfer',
          note: null,
          cancelledAt: null,
          cancelReason: null,
        },
        {
          id: '30000000-0000-4000-8000-000000000012',
          amount: 50000,
          paidOn: '2026-12-04',
          source: 'cash',
          note: null,
          cancelledAt: '2026-12-04T10:00:00Z',
          cancelReason: 'Typed twice',
        },
      ],
    },
  ],
};

describe('PurchaseRecords payments', () => {
  it('should show a received record as received, not as cancelled (T-79)', () => {
    const received: PurchaseRecordListPage = {
      ...page,
      records: [
        {
          ...page.records[0],
          status: 'received',
          paymentStatus: 'not_paid',
          amountOwed: 800000,
        },
      ],
    };
    renderWithIntl(
      <PurchaseRecords
        page={received}
        suppliers={[minh, kho]}
        items={[shirt, pants]}
        canEdit={true}
      />,
    );

    expect(screen.getByText('Received')).toBeInTheDocument();
    expect(screen.queryByText('Cancelled')).not.toBeInTheDocument();
  });

  it('should show the total in the primary colour of the theme', () => {
    renderSection(true);

    expect(screen.getByText('850,000 ₫')).toHaveClass('text-primary');
  });

  it('should show an amount still owed in the error colour', () => {
    renderSection(true);

    expect(screen.getByText('Partly paid')).toHaveClass('text-error-text');
    expect(screen.getByText('Still owed: 800,000 ₫')).toHaveClass(
      'text-error-text',
    );
  });

  it('should show a fully paid record in the success colour', () => {
    const paid: PurchaseRecordListPage = {
      ...page,
      records: [
        { ...page.records[0], paymentStatus: 'paid_in_full', amountOwed: 0 },
      ],
    };
    renderWithIntl(
      <PurchaseRecords
        page={paid}
        suppliers={[minh, kho]}
        items={[shirt, pants]}
        canEdit={true}
      />,
    );

    expect(screen.getByText('Paid in full')).toHaveClass('text-success-text');
    expect(screen.getByText('Still owed: 0 ₫')).toHaveClass(
      'text-success-text',
    );
  });

  it('should show the payment status and the amount still owed on each record', () => {
    renderSection(true);

    expect(screen.getByText('Partly paid')).toBeInTheDocument();
    expect(screen.getByText('Still owed: 800,000 ₫')).toBeInTheDocument();
  });

  it('should offer Record payment to the Admin on a waiting record', () => {
    renderSection(true);

    expect(
      screen.getByRole('button', { name: 'Record payment' }),
    ).toBeInTheDocument();
  });

  it('should offer Record payment on a received record that still owes money (D2)', () => {
    const received: PurchaseRecordListPage = {
      ...page,
      records: [
        {
          ...page.records[0],
          status: 'received',
          paymentStatus: 'not_paid',
          amountOwed: 800000,
        },
      ],
    };
    renderWithIntl(
      <PurchaseRecords
        page={received}
        suppliers={[minh, kho]}
        items={[shirt, pants]}
        canEdit={true}
      />,
    );

    expect(
      screen.getByRole('button', { name: 'Record payment' }),
    ).toBeInTheDocument();
  });

  it('should not offer Record payment on a received record that is paid in full', () => {
    const paid: PurchaseRecordListPage = {
      ...page,
      records: [
        {
          ...page.records[0],
          status: 'received',
          paymentStatus: 'paid_in_full',
          amountOwed: 0,
        },
      ],
    };
    renderWithIntl(
      <PurchaseRecords
        page={paid}
        suppliers={[minh, kho]}
        items={[shirt, pants]}
        canEdit={true}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Record payment' })).toBeNull();
  });

  it('should hide Record payment from a User who only has the Suppliers permission', () => {
    renderSection(false);

    expect(
      screen.queryByRole('button', { name: 'Record payment' }),
    ).not.toBeInTheDocument();
  });

  it('should list each payment with its amount, and offer Cancel payment for a live one', () => {
    renderWithIntl(
      <PurchaseRecords
        page={paidPage}
        suppliers={[minh, kho]}
        items={[shirt, pants]}
        canEdit
      />,
    );

    expect(screen.getByText('300,000 ₫')).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: 'Cancel payment' }),
    ).toHaveLength(1);
  });

  it('should show the reason of a cancelled payment and no cancel button for it', () => {
    renderWithIntl(
      <PurchaseRecords
        page={paidPage}
        suppliers={[minh, kho]}
        items={[shirt, pants]}
        canEdit
      />,
    );

    expect(screen.getByText('Cancelled: Typed twice')).toBeInTheDocument();
  });
});

describe('PurchaseRecords after a payment is saved', () => {
  it('should show the new amount still owed at once, without a reload', async () => {
    const updated = {
      ...page.records[0],
      paymentStatus: 'partly_paid' as const,
      amountOwed: 500000,
      payments: [
        {
          id: '30000000-0000-4000-8000-000000000021',
          amount: 300000,
          paidOn: '2026-12-05',
          source: 'cash' as const,
          note: null,
          cancelledAt: null,
          cancelReason: null,
        },
      ],
    };
    mockFetch(Response.json(updated, { status: 201 }));
    renderSection(true);

    await userEvent.click(
      screen.getByRole('button', { name: 'Record payment' }),
    );
    await userEvent.type(screen.getByLabelText('Amount'), '300000');
    await userEvent.click(screen.getByRole('button', { name: 'Save payment' }));

    await waitFor(() =>
      expect(screen.getByText('Still owed: 500,000 ₫')).toBeInTheDocument(),
    );
    expect(screen.getByText('300,000 ₫')).toBeInTheDocument();
  });
});

// The form opened from the Products-to-reorder list (T-71): one line is filled in with the
// item and the suggested quantity, and the supplier is the main one when there is one.
const renderPrefilledForm = (prefill: {
  skuId: string;
  quantity: number;
  supplierId: string | null;
}) =>
  renderWithIntl(
    <Dialog open>
      <DialogContent closeLabel="Close">
        <PurchaseRecordForm
          record={null}
          suppliers={[minh, kho]}
          items={[shirt]}
          mainSuppliers={{}}
          prefill={prefill}
          onCancel={vi.fn()}
          onSaved={vi.fn()}
        />
      </DialogContent>
    </Dialog>,
  );

describe('PurchaseRecordForm prefill', () => {
  it('should open with the item line, its quantity and the given supplier filled in', () => {
    renderPrefilledForm({
      skuId: shirt.skuId,
      quantity: 6,
      supplierId: kho.id,
    });

    expect(screen.getByRole('combobox', { name: 'Item 1' })).toHaveTextContent(
      'AO-01 · Ao so mi',
    );
    expect(screen.getByDisplayValue('6')).toBeInTheDocument();
    expect(
      screen.getByRole('combobox', { name: 'Supplier' }),
    ).toHaveTextContent('Kho Bac');
  });

  it('should leave the supplier empty when the prefill gives none', () => {
    renderPrefilledForm({ skuId: shirt.skuId, quantity: 6, supplierId: null });

    expect(
      screen.getByRole('combobox', { name: 'Supplier' }),
    ).not.toHaveTextContent('Kho Bac');
    expect(screen.getByRole('combobox', { name: 'Item 1' })).toHaveTextContent(
      'AO-01 · Ao so mi',
    );
  });
});
