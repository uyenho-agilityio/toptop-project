import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { ManualEntryForm } from '.';
import type { ShopView } from '@/types';

const activeShop: ShopView = {
  id: 'shop-1',
  name: 'Hoa Mai TikTok',
  platform: 'tiktok_shop',
  status: 'active',
  createdAt: '2026-12-03T10:00:00.000Z',
  connection: null,
  choices: [],
};

const inactiveShop: ShopView = {
  ...activeShop,
  id: 'shop-2',
  name: 'Hoa Mai Shopee',
  platform: 'shopee',
  status: 'inactive',
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const mockFetch = (...responses: Response[]) => {
  const fetchMock = vi.fn();
  for (const response of responses) fetchMock.mockResolvedValueOnce(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const renderForm = () =>
  renderWithIntl(<ManualEntryForm shops={[activeShop, inactiveShop]} />);

// Fills the first row of the ad spend table.
const fillAdSpendRow = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: 'Ad spend' }));
  await user.type(screen.getByLabelText('Date'), '2/12/2026');
  await user.type(screen.getByLabelText('Campaign name'), 'Flash sale');
  await user.type(screen.getByLabelText('Spend (VND)'), '1.200.000');
};

describe('ManualEntryForm: money inputs', () => {
  it('should show an amount grouped by thousands as it is typed', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('button', { name: 'Ad spend' }));

    await user.type(screen.getByLabelText('Spend (VND)'), '1200000');

    expect(screen.getByLabelText('Spend (VND)')).toHaveValue('1.200.000');
  });
});

const confirmDialog = async () => within(await screen.findByRole('dialog'));

describe('ManualEntryForm: choosing the record and the shop', () => {
  it('should offer the three record types, with Order chosen first', () => {
    renderForm();

    expect(screen.getByRole('button', { name: 'Order' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Ad spend' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(
      screen.getByRole('button', { name: 'Settlement line' }),
    ).toBeInTheDocument();
  });

  it('should offer only active shops and choose the first one', () => {
    renderForm();

    expect(
      screen.getByRole('button', { name: 'Hoa Mai TikTok' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: 'Hoa Mai Shopee' })).toBeNull();
  });

  it('should show the columns of the chosen record type only', async () => {
    const user = userEvent.setup();
    renderForm();

    expect(screen.getByLabelText('Order ID')).toBeInTheDocument();
    expect(screen.queryByLabelText('Campaign name')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Ad spend' }));

    expect(screen.getByLabelText('Campaign name')).toBeInTheDocument();
    expect(screen.queryByLabelText('Order ID')).toBeNull();
  });
});

describe('ManualEntryForm: validation (same schema as the import)', () => {
  it('should show no error on an untouched cell, and the error when it loses focus', async () => {
    const user = userEvent.setup();
    renderForm();

    expect(screen.queryByText('Enter a value.')).toBeNull();

    await user.click(screen.getByLabelText('Order ID'));
    await user.tab();

    expect(await screen.findByText('Enter a value.')).toBeInTheDocument();
  });

  it('should show every error on submit and send nothing', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(Response.json({}, { status: 201 }));
    renderForm();

    await user.click(screen.getByRole('button', { name: 'Review' }));

    expect(
      (await screen.findAllByText('Enter a value.')).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('should show the discount error when the discount is more than the line value', async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText('Order ID'), '580123');
    await user.type(screen.getByLabelText('Order time'), '2/12/2026 10:30');
    await user.type(screen.getByLabelText('SKU'), 'AO-01');
    await user.type(screen.getByLabelText('Quantity'), '1');
    await user.type(screen.getByLabelText('Unit price (VND)'), '100.000');
    await user.type(screen.getByLabelText('Discount (VND)'), '200.000');
    await user.click(screen.getByRole('button', { name: 'Review' }));

    expect(
      await screen.findByText('The discount is more than the line value.'),
    ).toBeInTheDocument();
  });
});

describe('ManualEntryForm: table rows', () => {
  it('should add an order line row, and keep at least one row', async () => {
    const user = userEvent.setup();
    renderForm();

    expect(screen.getByRole('button', { name: 'Remove row 1' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Add row' }));

    expect(screen.getAllByLabelText('SKU')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Remove row 2' }));
    expect(screen.getAllByLabelText('SKU')).toHaveLength(1);
  });

  it('should add more ad spend rows, each one record', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('button', { name: 'Ad spend' }));

    await user.click(screen.getByRole('button', { name: 'Add row' }));

    expect(screen.getAllByLabelText('Campaign name')).toHaveLength(2);
  });
});

describe('ManualEntryForm: confirmation before saving', () => {
  it('should open a confirmation and save nothing until it is confirmed', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(Response.json({}, { status: 201 }));
    renderForm();
    await fillAdSpendRow(user);

    await user.click(screen.getByRole('button', { name: 'Review' }));

    const dialog = await confirmDialog();
    expect(
      dialog.getByRole('heading', { name: 'Save this record?' }),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('should send nothing when the confirmation is cancelled', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(Response.json({}, { status: 201 }));
    renderForm();
    await fillAdSpendRow(user);

    await user.click(screen.getByRole('button', { name: 'Review' }));
    await user.click(
      (await confirmDialog()).getByRole('button', { name: 'Cancel' }),
    );

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('should save the row once confirmed, with the text the form holds', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(
      Response.json(
        { id: 'row-1', recordType: 'ad_spend', shopId: 'shop-1' },
        { status: 201 },
      ),
    );
    renderForm();
    await fillAdSpendRow(user);

    await user.click(screen.getByRole('button', { name: 'Review' }));
    await user.click(
      (await confirmDialog()).getByRole('button', { name: 'Save record' }),
    );

    expect(
      await screen.findByText('Record saved. It is in the change log.'),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/manual-entries');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      recordType: 'ad_spend',
      shopId: 'shop-1',
      entry: {
        spendDate: '2/12/2026',
        campaignId: '',
        campaignName: 'Flash sale',
        spend: '1.200.000',
        impressions: '',
        clicks: '',
        attributedRevenue: '',
      },
    });
  });

  it('should save each row as its own record and keep the row that was refused', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(
      Response.json(
        { id: 'row-1', recordType: 'ad_spend', shopId: 'shop-1' },
        { status: 201 },
      ),
      new Response('{}', { status: 409 }),
    );
    renderForm();
    await fillAdSpendRow(user);
    await user.click(screen.getByRole('button', { name: 'Add row' }));
    const names = screen.getAllByLabelText('Campaign name');
    await user.type(screen.getAllByLabelText('Date')[1], '2/12/2026');
    await user.type(names[1], 'Second campaign');
    await user.type(screen.getAllByLabelText('Spend (VND)')[1], '50.000');

    await user.click(screen.getByRole('button', { name: 'Review' }));
    await user.click(
      (await confirmDialog()).getByRole('button', { name: 'Save record' }),
    );

    expect(
      await screen.findByText('Row 2: This ad spend line already exists'),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    // The saved first row is gone; the refused second row stays for correction.
    expect(screen.getAllByLabelText('Campaign name')).toHaveLength(1);
    expect(screen.getByLabelText('Campaign name')).toHaveValue(
      'Second campaign',
    );
  });
});

describe('ManualEntryForm: refusals from the server', () => {
  it('should say the shop is inactive when the server refuses it (422)', async () => {
    const user = userEvent.setup();
    mockFetch(new Response('{}', { status: 422 }));
    renderForm();
    await fillAdSpendRow(user);

    await user.click(screen.getByRole('button', { name: 'Review' }));
    await user.click(
      (await confirmDialog()).getByRole('button', { name: 'Save record' }),
    );

    expect(
      await screen.findByText('Row 1: This shop is inactive'),
    ).toBeInTheDocument();
  });
});

describe('ManualEntryForm: order outcome (T-139)', () => {
  it('should show the outcome choice only when the status is cancelled or returned', async () => {
    renderForm();
    expect(screen.queryByRole('combobox', { name: 'Outcome' })).toBeNull();

    await userEvent.click(screen.getByRole('combobox', { name: 'Status' }));
    await userEvent.click(screen.getByRole('option', { name: 'Cancelled' }));

    expect(
      screen.getByRole('combobox', { name: 'Outcome' }),
    ).toBeInTheDocument();
  });
});
