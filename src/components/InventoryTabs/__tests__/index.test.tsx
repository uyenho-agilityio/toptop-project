import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderWithIntl } from '../../__tests__/intl';
import { InventoryTabs } from '..';

afterEach(() => {
  cleanup();
});

describe('InventoryTabs', () => {
  it('should link to the items list and to the platform products', () => {
    renderWithIntl(<InventoryTabs active="items" />);

    expect(screen.getByRole('link', { name: 'Items' })).toHaveAttribute(
      'href',
      '/inventory',
    );
    expect(
      screen.getByRole('link', { name: 'Platform products' }),
    ).toHaveAttribute('href', '/inventory?view=platform&status=pending');
  });

  it('should mark the tab that is open', () => {
    renderWithIntl(<InventoryTabs active="platform" />);

    expect(
      screen.getByRole('link', { name: 'Platform products' }),
    ).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Items' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('should link to the returns awaiting receipt', () => {
    renderWithIntl(<InventoryTabs active="returns" />);

    expect(
      screen.getByRole('link', { name: 'Returns awaiting receipt' }),
    ).toHaveAttribute('href', '/inventory?view=returns');
    expect(
      screen.getByRole('link', { name: 'Returns awaiting receipt' }),
    ).toHaveAttribute('aria-current', 'page');
  });

  it('should link to the products to reorder and mark it when open', () => {
    renderWithIntl(<InventoryTabs active="reorder" />);

    expect(screen.getByRole('link', { name: 'To reorder' })).toHaveAttribute(
      'href',
      '/inventory?view=reorder',
    );
    expect(screen.getByRole('link', { name: 'To reorder' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});
