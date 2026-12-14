import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type {
  InventoryStockAge,
  MovementFilter,
  MovementPage,
  StockListRow,
} from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { InventoryReports } from '.';

afterEach(() => {
  cleanup();
});

const noFilter: MovementFilter = { page: 1 };

const listRow = (overrides: Partial<StockListRow> = {}): StockListRow => ({
  skuId: 'sku-1',
  name: 'Ao so mi',
  variant: 'Trang / M',
  code: 'AO-01',
  unit: 'cai',
  stock: 3,
  reorderPoint: 5,
  lastSaleDate: null,
  ...overrides,
});

const movementPage = (rows: MovementPage['rows']): MovementPage => ({
  rows,
  total: rows.length,
  page: 1,
  pageSize: 20,
});

const baseProps = {
  windowDays: 30 as const,
  rows: [] as StockListRow[],
  stockAge: null as InventoryStockAge | null,
  movements: null as MovementPage | null,
  filter: noFilter,
};

describe('InventoryReports', () => {
  it('should mark the open section in the section links', () => {
    renderWithIntl(<InventoryReports {...baseProps} section="out" />);

    const nav = screen.getByRole('navigation', { name: 'Reports' });
    expect(
      within(nav).getByRole('link', { name: 'Out of stock' }),
    ).toHaveAttribute('aria-current', 'page');
    expect(
      within(nav).getByRole('link', { name: 'Low stock' }),
    ).not.toHaveAttribute('aria-current');
  });

  it('should list the item name, stock and reorder point of a low-stock row', () => {
    renderWithIntl(
      <InventoryReports
        {...baseProps}
        section="low"
        rows={[listRow({ stock: 3, reorderPoint: 5 })]}
      />,
    );

    const row = screen.getByRole('row', { name: /Ao so mi/ });
    expect(within(row).getByText('3')).toBeInTheDocument();
    expect(within(row).getByText('5')).toBeInTheDocument();
  });

  it('should show the empty message when a stock list has no item', () => {
    renderWithIntl(<InventoryReports {...baseProps} section="out" rows={[]} />);

    expect(screen.getByText('No item is out of stock.')).toBeInTheDocument();
  });

  it('should show "Never sold" for a slow-moving item with no sale', () => {
    renderWithIntl(
      <InventoryReports
        {...baseProps}
        section="slow"
        rows={[listRow({ lastSaleDate: null })]}
      />,
    );

    expect(screen.getByText('Never sold')).toBeInTheDocument();
  });

  it('should show the stock age bands with their totals', () => {
    renderWithIntl(
      <InventoryReports
        {...baseProps}
        section="age"
        stockAge={{
          rows: [],
          totals: { under30: 10, from30to90: 4, over90: 2 },
        }}
      />,
    );

    const totals = screen.getByRole('row', { name: /Total/ });
    expect(within(totals).getByText('10')).toBeInTheDocument();
    expect(within(totals).getByText('4')).toBeInTheDocument();
    expect(within(totals).getByText('2')).toBeInTheDocument();
  });

  it('should show each movement with its type label and signed quantity', () => {
    renderWithIntl(
      <InventoryReports
        {...baseProps}
        section="movements"
        movements={movementPage([
          {
            id: 'm-1',
            skuId: 'sku-1',
            name: 'Ao so mi',
            variant: null,
            code: 'AO-01',
            unit: 'cai',
            movementType: 'sale',
            quantity: -2,
            reasonCode: null,
            note: null,
            effectiveDate: '2026-12-10',
          },
        ])}
      />,
    );

    const row = screen.getByRole('row', { name: /Ao so mi/ });
    expect(within(row).getByText('Sale')).toBeInTheDocument();
    expect(within(row).getByText('-2')).toBeInTheDocument();
  });

  it('should show the movement filter fields only in the movement history', () => {
    renderWithIntl(
      <InventoryReports
        {...baseProps}
        section="movements"
        movements={movementPage([])}
      />,
    );

    expect(screen.getByLabelText('Item name or code')).toBeInTheDocument();
    expect(screen.getByLabelText('From')).toBeInTheDocument();
    expect(screen.getByLabelText('To')).toBeInTheDocument();
  });

  it('should not show the movement filter fields in a stock list', () => {
    renderWithIntl(<InventoryReports {...baseProps} section="low" rows={[]} />);

    expect(screen.queryByLabelText('From')).not.toBeInTheDocument();
  });
});
