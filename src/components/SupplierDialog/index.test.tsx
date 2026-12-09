import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupplierView } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { SupplierDialog } from '.';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const savedSupplier: SupplierView = {
  id: '7c1f5f0e-1d2a-4b8c-9e3f-000000000001',
  name: 'Xuong May Minh',
  contactPerson: 'Anh Minh',
  phone: '0909123456',
  email: 'minh@example.com',
  address: '12 Le Loi',
  notes: null,
  leadTimeDays: 5,
  creditDays: 30,
  status: 'active',
};

type DialogProps = ComponentProps<typeof SupplierDialog>;

const renderDialog = (overrides: Partial<DialogProps> = {}) => {
  const onSaved = vi.fn();
  const onOpenChange = vi.fn();
  renderWithIntl(
    <SupplierDialog
      isOpen
      supplier={null}
      onSaved={onSaved}
      onOpenChange={onOpenChange}
      {...overrides}
    />,
  );
  return { onSaved, onOpenChange };
};

describe('SupplierDialog', () => {
  it('should mark only the name as required with a red asterisk', () => {
    renderDialog();

    expect(screen.getByLabelText('Name')).toHaveAttribute(
      'aria-required',
      'true',
    );
    expect(screen.getByLabelText('Phone')).not.toHaveAttribute('aria-required');
    expect(screen.getByLabelText('Contact person')).not.toHaveAttribute(
      'aria-required',
    );
    const marker = screen.getByText('*');
    expect(marker).toHaveClass('text-error-text');
    expect(marker).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getAllByText('*')).toHaveLength(1);
  });

  it('should ask for a name, and send nothing when it is blank', async () => {
    const fetchMock = mockFetch(Response.json(savedSupplier, { status: 201 }));
    const user = userEvent.setup();
    const { onSaved } = renderDialog();

    await user.click(screen.getByRole('button', { name: 'Add supplier' }));

    expect(screen.getByText('Enter a name.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('should send the new supplier with its details and report it saved', async () => {
    const fetchMock = mockFetch(Response.json(savedSupplier, { status: 201 }));
    const user = userEvent.setup();
    const { onSaved } = renderDialog();

    await user.type(screen.getByLabelText('Name'), 'Xuong May Minh');
    await user.type(screen.getByLabelText('Contact person'), 'Anh Minh');
    await user.type(screen.getByLabelText('Phone'), '0909123456');
    await user.type(screen.getByLabelText('Email'), 'minh@example.com');
    await user.type(screen.getByLabelText('Lead time (days)'), '5');
    await user.type(screen.getByLabelText('Credit days'), '30');
    await user.click(screen.getByRole('button', { name: 'Add supplier' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/suppliers');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      name: 'Xuong May Minh',
      contactPerson: 'Anh Minh',
      phone: '0909123456',
      email: 'minh@example.com',
      address: '',
      notes: '',
      leadTimeDays: 5,
      creditDays: 30,
    });
  });

  it('should send empty days as no value', async () => {
    const fetchMock = mockFetch(Response.json(savedSupplier, { status: 201 }));
    const user = userEvent.setup();
    renderDialog();

    await user.type(screen.getByLabelText('Name'), 'Kho Bac');
    await user.click(screen.getByRole('button', { name: 'Add supplier' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      leadTimeDays: null,
      creditDays: null,
    });
  });

  it('should refuse a phone with letters and send nothing', async () => {
    const fetchMock = mockFetch(Response.json(savedSupplier, { status: 201 }));
    const user = userEvent.setup();
    renderDialog();

    await user.type(screen.getByLabelText('Name'), 'Kho Bac');
    await user.type(screen.getByLabelText('Phone'), 'call me');
    await user.click(screen.getByRole('button', { name: 'Add supplier' }));

    expect(
      screen.getByText(
        'Check the phone, email and days. Days are whole numbers from 0 to 365.',
      ),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('should show the name-in-use message when the server answers 409', async () => {
    mockFetch(new Response('{}', { status: 409 }));
    const user = userEvent.setup();
    const { onSaved } = renderDialog();

    await user.type(screen.getByLabelText('Name'), 'Xuong May Minh');
    await user.click(screen.getByRole('button', { name: 'Add supplier' }));

    expect(
      await screen.findByText('A supplier with this name already exists.'),
    ).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('should fill the form from the supplier and send only the fields that changed', async () => {
    const fetchMock = mockFetch(Response.json(savedSupplier));
    const user = userEvent.setup();
    const { onSaved } = renderDialog({ supplier: savedSupplier });

    expect(screen.getByLabelText('Name')).toHaveValue('Xuong May Minh');
    expect(screen.getByLabelText('Lead time (days)')).toHaveValue('5');

    await user.clear(screen.getByLabelText('Credit days'));
    await user.type(screen.getByLabelText('Credit days'), '45');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`/api/suppliers/${savedSupplier.id}`);
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body)).toEqual({ creditDays: 45 });
  });

  it('should clear a field that was emptied on edit', async () => {
    const fetchMock = mockFetch(Response.json(savedSupplier));
    const user = userEvent.setup();
    renderDialog({ supplier: savedSupplier });

    await user.clear(screen.getByLabelText('Address'));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      address: '',
    });
  });

  it('should send nothing and just close when an edit changes nothing', async () => {
    const fetchMock = mockFetch(Response.json(savedSupplier));
    const user = userEvent.setup();
    const { onOpenChange, onSaved } = renderDialog({
      supplier: savedSupplier,
    });

    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onSaved).not.toHaveBeenCalled();
  });
});
