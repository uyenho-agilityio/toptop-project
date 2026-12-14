import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OpeningStockItem } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { InventoryBulkEntry } from '.';

const postBulkOpeningCount = vi.fn();
const onSaved = vi.fn();

vi.mock('@/services', () => ({
  postBulkOpeningCount: (input: unknown) => postBulkOpeningCount(input),
}));

afterEach(() => {
  cleanup();
  postBulkOpeningCount.mockReset();
  onSaved.mockReset();
});

const items: OpeningStockItem[] = [
  {
    skuId: '5f3c3e4a-8b1c-4d2e-9a7f-1234567890ab',
    name: 'Ao so mi',
    variant: 'Trang / M',
    code: 'AO-01',
    unit: 'cai',
  },
  {
    skuId: '7a1d2b3c-4e5f-4a6b-8c7d-0123456789ab',
    name: 'Quan jean',
    variant: null,
    code: 'QJ-01',
    unit: 'cai',
  },
];

describe('InventoryBulkEntry', () => {
  it('should list each item never counted with a count field', () => {
    renderWithIntl(
      <InventoryBulkEntry
        isOpen
        items={items}
        onOpenChange={vi.fn()}
        onSaved={onSaved}
      />,
    );

    expect(screen.getByText(/Ao so mi/)).toBeTruthy();
    expect(screen.getByLabelText('Count of Ao so mi')).toBeTruthy();
    expect(screen.getByLabelText('Count of Quan jean')).toBeTruthy();
  });

  it('should post only the counts that were filled in', async () => {
    postBulkOpeningCount.mockResolvedValue({ posted: 1, skipped: 0 });
    renderWithIntl(
      <InventoryBulkEntry
        isOpen
        items={items}
        onOpenChange={vi.fn()}
        onSaved={onSaved}
      />,
    );

    await userEvent.type(screen.getByLabelText('Count of Ao so mi'), '7');
    await userEvent.click(screen.getByRole('button', { name: 'Save counts' }));

    expect(postBulkOpeningCount).toHaveBeenCalledWith({
      lines: [{ skuId: '5f3c3e4a-8b1c-4d2e-9a7f-1234567890ab', quantity: 7 }],
    });
    expect(onSaved).toHaveBeenCalled();
  });

  it('should refuse a negative count before it is sent', async () => {
    renderWithIntl(
      <InventoryBulkEntry
        isOpen
        items={items}
        onOpenChange={vi.fn()}
        onSaved={onSaved}
      />,
    );

    await userEvent.type(screen.getByLabelText('Count of Ao so mi'), '-3');
    await userEvent.click(screen.getByRole('button', { name: 'Save counts' }));

    expect(postBulkOpeningCount).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain(
      'whole numbers of 0 or more',
    );
  });
});
