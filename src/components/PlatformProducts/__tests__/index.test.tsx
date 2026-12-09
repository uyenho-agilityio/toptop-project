import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlatformListingRow } from '@/types';
import { renderWithIntl } from '../../__tests__/intl';
import { PlatformProducts } from '..';

vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

afterEach(() => {
  cleanup();
});

const pending: PlatformListingRow = {
  id: 'listing-1',
  platformSkuId: 'PLATFORM-41',
  name: 'Vay hoa',
  variation: 'Do',
  status: 'pending',
  items: [{ code: 'DRAFT-41', quantity: 1 }],
};

const linked: PlatformListingRow = {
  id: 'listing-2',
  platformSkuId: 'PLATFORM-40',
  name: 'Ao so mi',
  variation: null,
  status: 'linked',
  items: [{ code: 'AO-01', quantity: 2 }],
};

const items = [{ id: 'sku-1', code: 'AO-01', name: 'Ao so mi' }];

describe('PlatformProducts', () => {
  it('should list the pending products with a confirm action for the Admin', () => {
    renderWithIntl(
      <PlatformProducts
        rows={[pending]}
        status="pending"
        items={items}
        canEdit
      />,
    );

    expect(screen.getByText('Vay hoa')).toBeInTheDocument();
    expect(screen.getByText(/PLATFORM-41/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeInTheDocument();
  });

  it('should show the items and quantities of a linked product with a change action', () => {
    renderWithIntl(
      <PlatformProducts
        rows={[linked]}
        status="linked"
        items={items}
        canEdit
      />,
    );

    expect(screen.getByText('AO-01 × 2')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Change link' }),
    ).toBeInTheDocument();
  });

  it('should show no action to a User, who only reads the list', () => {
    renderWithIntl(
      <PlatformProducts
        rows={[pending]}
        status="pending"
        items={items}
        canEdit={false}
      />,
    );

    expect(
      screen.queryByRole('button', { name: 'Confirm' }),
    ).not.toBeInTheDocument();
  });
});
