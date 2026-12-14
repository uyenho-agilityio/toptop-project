import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReorderPointView } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { ReorderPoint } from '.';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const view = (overrides: Partial<ReorderPointView> = {}): ReorderPointView => ({
  skuId: 'sku-1',
  windowDays: 30,
  unitsSold: 90,
  averagePerDay: 3,
  leadTimeDays: 5,
  safetyStock: 4,
  calculated: 19,
  manual: false,
  value: 19,
  missing: [],
  ...overrides,
});

// Answers the figure route with `figure`, the window route with 30 days, and the window
// save with the day count it was sent.
const mockApi = (figure: ReorderPointView) => {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/window') && init?.method === 'PUT') {
      const { windowDays } = JSON.parse(String(init.body));
      return Response.json({ windowDays });
    }
    if (url.endsWith('/window')) return Response.json({ windowDays: 30 });
    return Response.json(figure);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('ReorderPoint', () => {
  it('should show the reorder point with the average and the lead time', async () => {
    mockApi(view());

    renderWithIntl(<ReorderPoint itemId="sku-1" canChangeWindow={false} />);

    expect(await screen.findByText('Reorder at 19 units')).toBeInTheDocument();
    expect(screen.getByText('Average sold per day')).toBeInTheDocument();
    expect(screen.getByText('Lead time (days)')).toBeInTheDocument();
  });

  it('should show no figure and name the missing lead time', async () => {
    mockApi(
      view({
        value: null,
        calculated: null,
        leadTimeDays: null,
        missing: ['leadTime'],
      }),
    );

    renderWithIntl(<ReorderPoint itemId="sku-1" canChangeWindow={false} />);

    expect(await screen.findByText('No reorder point yet')).toBeInTheDocument();
    expect(screen.getByText(/Missing: lead time/)).toBeInTheDocument();
    expect(screen.queryByText(/Reorder at/)).not.toBeInTheDocument();
  });

  it('should label a manual reorder level as set manually', async () => {
    mockApi(view({ value: 40, manual: true }));

    renderWithIntl(<ReorderPoint itemId="sku-1" canChangeWindow={false} />);

    expect(await screen.findByText('Reorder at 40 units')).toBeInTheDocument();
    expect(screen.getByText('Set manually')).toBeInTheDocument();
  });

  it('should explain the average in plain words when the Admin asks', async () => {
    const user = userEvent.setup();
    mockApi(view());
    renderWithIntl(<ReorderPoint itemId="sku-1" canChangeWindow={false} />);
    await screen.findByText('Reorder at 19 units');

    await user.click(
      screen.getByRole('button', { name: 'Explain Average sold per day' }),
    );

    expect(
      screen.getByText(
        'Units sold in the last 30 days, divided by 30. Cancelled orders are not counted.',
      ),
    ).toBeInTheDocument();
  });

  it('should explain the lead time in plain words when the Admin asks', async () => {
    const user = userEvent.setup();
    mockApi(view());
    renderWithIntl(<ReorderPoint itemId="sku-1" canChangeWindow={false} />);
    await screen.findByText('Reorder at 19 units');

    await user.click(
      screen.getByRole('button', { name: 'Explain Lead time (days)' }),
    );

    expect(
      screen.getByText(
        'How many days the supplier takes to deliver after you order. It comes from the item, or from its main supplier.',
      ),
    ).toBeInTheDocument();
  });

  it('should explain the safety stock in plain words when the Admin asks', async () => {
    const user = userEvent.setup();
    mockApi(view());
    renderWithIntl(<ReorderPoint itemId="sku-1" canChangeWindow={false} />);
    await screen.findByText('Reorder at 19 units');

    await user.click(
      screen.getByRole('button', { name: 'Explain Safety stock' }),
    );

    expect(
      screen.getByText(
        'Extra units kept on hand in case sales run above the average. It is 0 unless set.',
      ),
    ).toBeInTheDocument();
  });

  it('should let an Admin change the window and save it for the Business', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(view());
    renderWithIntl(<ReorderPoint itemId="sku-1" canChangeWindow />);
    await screen.findByText('Reorder at 19 units');

    await user.click(
      screen.getByRole('combobox', { name: 'Days to average over' }),
    );
    await user.click(screen.getByRole('option', { name: '60' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/reorder-point/window',
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ windowDays: 60 }),
        }),
      ),
    );
  });

  it('should use the shared select for the window, not a native select', async () => {
    mockApi(view());

    const { container } = renderWithIntl(
      <ReorderPoint itemId="sku-1" canChangeWindow />,
    );
    await screen.findByText('Reorder at 19 units');

    expect(container.querySelector('select')).toBeNull();
    expect(
      screen.getByRole('combobox', { name: 'Days to average over' }),
    ).toBeInTheDocument();
  });

  it('should show no missing input when a manual level is set', async () => {
    mockApi(
      view({ value: 40, manual: true, calculated: null, leadTimeDays: null }),
    );

    renderWithIntl(<ReorderPoint itemId="sku-1" canChangeWindow={false} />);

    expect(await screen.findByText('Reorder at 40 units')).toBeInTheDocument();
    expect(screen.getByText('Set manually')).toBeInTheDocument();
    expect(screen.queryByText(/^Missing:/)).not.toBeInTheDocument();
  });

  it('should not offer the window to a User who is not an Admin', async () => {
    mockApi(view());

    renderWithIntl(<ReorderPoint itemId="sku-1" canChangeWindow={false} />);

    await screen.findByText('Reorder at 19 units');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(
      screen.getByText('Only an Admin can change the window.'),
    ).toBeInTheDocument();
  });
});
