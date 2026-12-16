import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InventoryPaging } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { InventoryPagination } from '.';

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('q=ao&view=items&page=2'),
}));

vi.mock('@/i18n', async () => {
  const React = await import('react');
  return {
    Link: ({
      href,
      children,
      ...rest
    }: {
      href: string;
      children: React.ReactNode;
    }) => React.createElement('a', { href, ...rest }, children),
    useRouter: () => ({ push: pushMock }),
    usePathname: () => '/inventory',
  };
});

afterEach(() => {
  cleanup();
  pushMock.mockReset();
});

const paging = (overrides: Partial<InventoryPaging> = {}): InventoryPaging => ({
  page: 2,
  pageSize: 5,
  pageCount: 4,
  total: 17,
  from: 6,
  to: 10,
  ...overrides,
});

describe('InventoryPagination', () => {
  it('should show the range of the rows and the total', () => {
    renderWithIntl(<InventoryPagination paging={paging()} />);

    expect(screen.getByText('6–10 of 17')).toBeTruthy();
  });

  it('should keep the other URL params on the previous and next page links', () => {
    renderWithIntl(<InventoryPagination paging={paging()} />);

    expect(
      screen.getByRole('link', { name: 'Previous page' }).getAttribute('href'),
    ).toBe('/inventory?q=ao&view=items&page=1');
    expect(
      screen.getByRole('link', { name: 'Next page' }).getAttribute('href'),
    ).toBe('/inventory?q=ao&view=items&page=3');
  });

  it('should show no previous link on the first page', () => {
    renderWithIntl(
      <InventoryPagination paging={paging({ page: 1, from: 1, to: 5 })} />,
    );

    expect(screen.queryByRole('link', { name: 'Previous page' })).toBeNull();
  });

  it('should offer the page sizes the caller gives, for a list that is not the Inventory one', async () => {
    renderWithIntl(
      <InventoryPagination
        paging={paging({ pageSize: 20 })}
        sizes={[20, 50, 100]}
      />,
    );

    await userEvent.click(
      screen.getByRole('combobox', { name: 'Rows per page' }),
    );

    expect(screen.getByRole('option', { name: '50' })).toBeTruthy();
    expect(screen.getByRole('option', { name: '100' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: '5' })).toBeNull();
  });

  it('should go back to the first page when the rows per page change', async () => {
    renderWithIntl(<InventoryPagination paging={paging()} />);

    await userEvent.click(
      screen.getByRole('combobox', { name: 'Rows per page' }),
    );
    await userEvent.click(screen.getByRole('option', { name: '20' }));

    expect(pushMock).toHaveBeenCalledWith(
      '/inventory?q=ao&view=items&pageSize=20',
    );
  });
});

describe('InventoryPagination with its own paging keys', () => {
  it('should page and size the list with the keys it is given, keeping the other params', async () => {
    renderWithIntl(
      <InventoryPagination
        paging={paging()}
        pageParam="latestPage"
        pageSizeParam="latestPageSize"
      />,
    );

    expect(
      screen.getByRole('link', { name: 'Next page' }).getAttribute('href'),
    ).toBe('/inventory?q=ao&view=items&page=2&latestPage=3');

    await userEvent.click(
      screen.getByRole('combobox', { name: 'Rows per page' }),
    );
    await userEvent.click(screen.getByRole('option', { name: '20' }));

    expect(pushMock).toHaveBeenCalledWith(
      '/inventory?q=ao&view=items&page=2&latestPageSize=20',
    );
  });
});
