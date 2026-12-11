import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../../__tests__/intl';
import { Payables } from '..';

// The payables figures on the Suppliers tab (T-80, Q-PERM-2). The User sees the three figures
// with their record counts. A User without the Suppliers permission sees nothing (Q-PERM-3).

afterEach(() => {
  cleanup();
});

const mockFetch = (body: unknown, status = 200) => {
  const fetchMock = vi.fn().mockResolvedValue(Response.json(body, { status }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const figures = {
  owed: { amount: 500000, count: 1 },
  dueSoon: { amount: 30000, count: 1 },
  overdue: { amount: 20000, count: 2 },
};

describe('Payables', () => {
  it('should show the amount still owed with its record count', async () => {
    mockFetch(figures);

    renderWithIntl(<Payables />);

    const owedCard = (await screen.findByText('Still owed'))
      .parentElement as HTMLElement;
    expect(within(owedCard).getByText('500,000 ₫')).toBeInTheDocument();
    expect(within(owedCard).getByText('1 record')).toBeInTheDocument();
  });

  it('should show due soon and overdue as separate figures', async () => {
    mockFetch(figures);

    renderWithIntl(<Payables />);

    expect(await screen.findByText('Due within 7 days')).toBeInTheDocument();
    expect(screen.getByText('30,000 ₫')).toBeInTheDocument();
    expect(screen.getByText('Overdue')).toBeInTheDocument();
    expect(screen.getByText('20,000 ₫')).toBeInTheDocument();
    expect(screen.getByText('2 records')).toBeInTheDocument();
  });

  it('should show nothing to a User without the Suppliers permission', async () => {
    const fetchMock = mockFetch({ error: 'No access' }, 403);

    renderWithIntl(<Payables />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });
    expect(screen.queryByText('Still owed')).not.toBeInTheDocument();
    expect(screen.queryByText('500,000 ₫')).not.toBeInTheDocument();
  });
});
