import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { StockEntryDialog } from '.';

// "Enter stock" (T-72, spec m3-inventory Q-STK-7, design Q2, Q6): the Admin posts a movement
// by hand. The reason list is fixed, "Other" needs a note, and the sign of a damage is set
// by the movement type, not typed by the Admin.

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const postedBody = (fetchMock: ReturnType<typeof vi.fn>) =>
  JSON.parse(String(fetchMock.mock.calls[0][1].body));

const mockPost = (response: Response) => {
  const fetchMock = vi.fn(async () => response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const LOT_ID = '11111111-1111-4111-8111-111111111111';
const postCalls = (fetchMock: ReturnType<typeof vi.fn>) =>
  fetchMock.mock.calls.filter(call => call[1]?.method === 'POST');
const postedCallBody = (fetchMock: ReturnType<typeof vi.fn>) =>
  JSON.parse(String(postCalls(fetchMock)[0][1].body));
// Answers the lot list with `lots` and the movement post with 201.
const mockPostWithLots = (lots: unknown[]) => {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
    init?.method === 'POST'
      ? new Response(null, { status: 201 })
      : Response.json(lots),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const renderLotDialogFor = (props: { isCounted: boolean }) =>
  renderWithIntl(
    <StockEntryDialog
      isOpen
      skuId="sku-1"
      isLotTracked
      isCounted={props.isCounted}
      onOpenChange={vi.fn()}
      onSaved={vi.fn()}
    />,
  );

const renderDialog = (onSaved = vi.fn()) =>
  renderWithIntl(
    <StockEntryDialog
      isOpen
      skuId="sku-1"
      onOpenChange={vi.fn()}
      onSaved={onSaved}
    />,
  );

describe('StockEntryDialog', () => {
  it('should start at opening stock or count when the item has no stock counted yet', () => {
    renderWithIntl(
      <StockEntryDialog
        isOpen
        skuId="sku-1"
        isCounted={false}
        onOpenChange={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    expect(
      screen.getByRole('combobox', { name: 'Movement' }),
    ).toHaveTextContent('Opening stock or count');
  });

  it('should ask for a note only when the reason is "Other"', async () => {
    const user = userEvent.setup();
    renderDialog();

    expect(screen.queryByRole('textbox', { name: 'Note' })).toBeNull();

    await user.click(screen.getByRole('combobox', { name: 'Reason' }));
    await user.click(screen.getByRole('option', { name: 'Other' }));

    expect(screen.getByRole('textbox', { name: 'Note' })).toBeInTheDocument();
  });

  it('should post damage as a negative quantity with its reason', async () => {
    const user = userEvent.setup();
    const fetchMock = mockPost(
      Response.json({ id: 'move-1' }, { status: 201 }),
    );
    const onSaved = vi.fn();
    renderDialog(onSaved);

    await user.click(screen.getByRole('combobox', { name: 'Movement' }));
    await user.click(screen.getByRole('option', { name: 'Damage' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Quantity' }), '2');
    await user.click(screen.getByRole('combobox', { name: 'Reason' }));
    await user.click(
      screen.getByRole('option', { name: 'Damaged in transit' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(postedBody(fetchMock)).toMatchObject({
      skuId: 'sku-1',
      movementType: 'damage',
      quantity: -2,
      reasonCode: 'damaged_in_transit',
    });
  });

  it('should show the server message when the save is refused', async () => {
    const user = userEvent.setup();
    mockPost(
      Response.json(
        { error: 'Only an Admin can change stock' },
        { status: 403 },
      ),
    );
    renderDialog();

    await user.click(screen.getByRole('combobox', { name: 'Movement' }));
    await user.click(screen.getByRole('option', { name: 'Receipt' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Quantity' }), '5');
    await user.type(
      screen.getByRole('spinbutton', { name: 'Unit cost (VND per unit)' }),
      '100000',
    );
    await user.click(screen.getByRole('combobox', { name: 'Reason' }));
    await user.click(
      screen.getByRole('option', { name: 'Supplier short delivery' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText('Only an Admin can change stock'),
    ).toBeInTheDocument();
  });

  it('should ask for the unit cost when a receipt leaves it blank', async () => {
    const user = userEvent.setup();
    const fetchMock = mockPost(new Response(null, { status: 201 }));
    renderDialog();

    await user.click(screen.getByRole('combobox', { name: 'Movement' }));
    await user.click(screen.getByRole('option', { name: 'Receipt' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Quantity' }), '5');
    await user.click(screen.getByRole('combobox', { name: 'Reason' }));
    await user.click(
      screen.getByRole('option', { name: 'Supplier short delivery' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Enter the unit cost.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

// A receipt of a product tracked by lot (T-67, Q-TRK-2): the lot code is optional, the
// expiry date is required and the manufacturing date is optional.
describe('StockEntryDialog for a lot-tracked product', () => {
  const renderLotDialog = () =>
    renderWithIntl(
      <StockEntryDialog
        isOpen
        skuId="sku-1"
        isLotTracked
        onOpenChange={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

  it('should show the lot fields only for a product tracked by lot', () => {
    renderWithIntl(
      <StockEntryDialog
        isOpen
        skuId="sku-1"
        onOpenChange={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    expect(screen.queryByLabelText('Lot code')).toBeNull();
    expect(screen.queryByLabelText('Expiry date')).toBeNull();
  });

  it('should ask for the lot code, the expiry date and the manufacturing date', () => {
    renderLotDialog();

    expect(screen.getByLabelText('Lot code')).toBeInTheDocument();
    expect(screen.getByLabelText('Expiry date')).toBeInTheDocument();
    expect(screen.getByLabelText('Manufacturing date')).toBeInTheDocument();
  });

  it('should refuse a lot receipt without an expiry date', async () => {
    const user = userEvent.setup();
    const fetchMock = mockPost(new Response(null, { status: 201 }));
    renderLotDialog();

    await user.type(screen.getByRole('spinbutton', { name: 'Quantity' }), '6');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText('Enter the lot and its expiry date.'),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('should post the lot with the receipt', async () => {
    const user = userEvent.setup();
    const fetchMock = mockPost(new Response(null, { status: 201 }));
    renderLotDialog();

    await user.type(screen.getByRole('spinbutton', { name: 'Quantity' }), '6');
    await user.type(
      screen.getByRole('spinbutton', { name: 'Unit cost (VND per unit)' }),
      '100000',
    );
    await user.click(screen.getByRole('combobox', { name: 'Reason' }));
    await user.click(
      screen.getByRole('option', { name: 'Supplier short delivery' }),
    );
    await user.type(screen.getByLabelText('Lot code'), 'LOT-N1');
    fireEvent.change(screen.getByLabelText('Expiry date'), {
      target: { value: '2027-05-31' },
    });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(postedBody(fetchMock)).toMatchObject({
      movementType: 'receipt',
      unitCost: 100_000,
      quantity: 6,
      lot: { lotCode: 'LOT-N1', expiresOn: '2027-05-31' },
    });
  });

  it('should post a lot entered at a count as the new lot of the count', async () => {
    const user = userEvent.setup();
    const fetchMock = mockPostWithLots([]);
    renderLotDialogFor({ isCounted: false });

    await user.type(
      screen.getByRole('spinbutton', { name: 'Counted quantity' }),
      '3',
    );
    await user.click(screen.getByRole('combobox', { name: 'Lot' }));
    await user.click(screen.getByRole('option', { name: 'New lot' }));
    await user.type(screen.getByLabelText('Lot code'), 'LOT-C1');
    fireEvent.change(screen.getByLabelText('Expiry date'), {
      target: { value: '2027-03-31' },
    });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(postCalls(fetchMock)).toHaveLength(1));
    expect(postedCallBody(fetchMock)).toMatchObject({
      movementType: 'count',
      quantity: 3,
      lot: { lotCode: 'LOT-C1', expiresOn: '2027-03-31' },
    });
  });

  it('should post an adjustment with the lot the Admin picks', async () => {
    const user = userEvent.setup();
    const fetchMock = mockPostWithLots([
      { id: LOT_ID, lotCode: 'LOT-A', expiresOn: '2027-06-30', quantity: 5 },
    ]);
    renderLotDialogFor({ isCounted: true });

    await user.click(screen.getByRole('combobox', { name: 'Movement' }));
    await user.click(screen.getByRole('option', { name: 'Adjustment' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Quantity' }), '2');
    await user.click(screen.getByRole('combobox', { name: 'Lot' }));
    await user.click(screen.getByRole('option', { name: 'LOT-A' }));
    await user.click(screen.getByRole('combobox', { name: 'Reason' }));
    await user.click(screen.getByRole('option', { name: 'Found on recount' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(postCalls(fetchMock)).toHaveLength(1));
    expect(postedCallBody(fetchMock)).toMatchObject({
      movementType: 'adjustment',
      quantity: 2,
      lotId: LOT_ID,
    });
  });

  it('should open at the movement it is given, such as an adjustment', () => {
    renderWithIntl(
      <StockEntryDialog
        isOpen
        skuId="sku-1"
        isCounted
        initialMovement="adjustment"
        onOpenChange={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    expect(
      screen.getByRole('combobox', { name: 'Movement' }),
    ).toHaveTextContent('Adjustment');
  });
});
