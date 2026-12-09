import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupplierListPage, SupplierView } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { SupplierList } from '.';

vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const minh: SupplierView = {
  id: 'supplier-1',
  name: 'Xuong May Minh',
  contactPerson: 'Anh Minh',
  phone: '0909123456',
  email: 'minh@example.com',
  address: '12 Le Loi',
  notes: 'Giao hang buoi sang',
  leadTimeDays: 5,
  creditDays: 30,
  status: 'active',
};

const kho: SupplierView = {
  ...minh,
  id: 'supplier-2',
  name: 'Kho Bac',
  contactPerson: null,
  phone: null,
  email: null,
  address: null,
  notes: null,
  leadTimeDays: null,
  creditDays: 0,
  status: 'inactive',
};

const pageOf = (suppliers: SupplierView[]): SupplierListPage => ({
  suppliers,
});

const renderList = (
  overrides: Partial<Parameters<typeof SupplierList>[0]> = {},
) =>
  renderWithIntl(
    <SupplierList page={pageOf([minh, kho])} canEdit {...overrides} />,
  );

describe('SupplierList', () => {
  it('should show the contact details, lead time, credit days and status columns for the Admin', () => {
    renderList();

    for (const heading of [
      'Name',
      'Contact person',
      'Phone',
      'Email',
      'Lead time',
      'Credit days',
      'Status',
      'Actions',
    ]) {
      expect(
        screen.getByRole('columnheader', { name: heading }),
      ).toBeInTheDocument();
    }
  });

  it('should show lead time and credit days in days, and a missing value as not entered', () => {
    renderList();
    const row = screen.getAllByRole('row')[1];

    expect(within(row).getByText('5 days')).toBeInTheDocument();
    expect(within(row).getByText('30 days')).toBeInTheDocument();
    const otherRow = screen.getAllByRole('row')[2];
    expect(within(otherRow).getByText('0 days')).toBeInTheDocument();
    expect(within(otherRow).getAllByText('Not entered').length).toBeGreaterThan(
      0,
    );
  });

  it('should show the status of each supplier', () => {
    renderList();

    expect(screen.getAllByText('Active').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Inactive').length).toBeGreaterThan(0);
  });

  it('should show the add button and the row actions to the Admin', () => {
    renderList();

    expect(
      screen.getByRole('button', { name: 'Add supplier' }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: 'Edit' }).length,
    ).toBeGreaterThan(0);
  });

  it('should hide the add button and the actions from a User who only views the list', () => {
    renderList({ canEdit: false });

    expect(
      screen.queryByRole('button', { name: 'Add supplier' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('columnheader', { name: 'Actions' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Edit' }),
    ).not.toBeInTheDocument();
  });

  it('should open the add dialog from the add button', async () => {
    const user = userEvent.setup();
    renderList();

    await user.click(screen.getByRole('button', { name: 'Add supplier' }));

    expect(
      await screen.findByRole('dialog', { name: 'Add a supplier' }),
    ).toBeInTheDocument();
  });

  it('should open the edit dialog with the supplier to change', async () => {
    const user = userEvent.setup();
    renderList();

    await user.click(screen.getAllByRole('button', { name: 'Edit' })[0]);

    const dialog = await screen.findByRole('dialog', {
      name: 'Edit a supplier',
    });
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Xuong May Minh');
  });

  it('should deactivate an active supplier and reactivate an inactive one', async () => {
    const fetchMock = mockFetch(Response.json(minh));
    const user = userEvent.setup();
    renderList();

    await user.click(screen.getAllByRole('button', { name: 'Deactivate' })[0]);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock.mock.calls[0][0]).toBe('/api/suppliers/supplier-1');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      status: 'inactive',
    });

    await user.click(screen.getAllByRole('button', { name: 'Reactivate' })[0]);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock.mock.calls[1][0]).toBe('/api/suppliers/supplier-2');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
      status: 'active',
    });
  });

  it('should say the change failed when the server refuses it', async () => {
    mockFetch(new Response('{}', { status: 500 }));
    const user = userEvent.setup();
    renderList();

    await user.click(screen.getAllByRole('button', { name: 'Deactivate' })[0]);

    expect(
      await screen.findByText('The change could not be saved. Try again.'),
    ).toBeInTheDocument();
  });

  it('should show the empty message when there are no suppliers', () => {
    renderList({ page: pageOf([]) });

    expect(
      screen.getByText(
        'No suppliers yet. Add one to start your purchase records.',
      ),
    ).toBeInTheDocument();
  });
});
