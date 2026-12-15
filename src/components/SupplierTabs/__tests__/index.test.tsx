import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderWithIntl } from '../../__tests__/intl';
import { SupplierTabs } from '..';

afterEach(() => {
  cleanup();
});

describe('SupplierTabs', () => {
  it('should link to the suppliers and to the purchase records as two tabs', () => {
    renderWithIntl(<SupplierTabs active="suppliers" />);

    expect(screen.getByRole('link', { name: 'Suppliers' })).toHaveAttribute(
      'href',
      '/supplier',
    );
    expect(
      screen.getByRole('link', { name: 'Purchase records' }),
    ).toHaveAttribute('href', '/supplier?view=purchases');
  });

  it('should mark the open tab as the current page', () => {
    renderWithIntl(<SupplierTabs active="purchases" />);

    expect(
      screen.getByRole('link', { name: 'Purchase records' }),
    ).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Suppliers' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('should link to the analysis as a third tab and mark it as the current page', () => {
    renderWithIntl(<SupplierTabs active="analysis" />);

    expect(screen.getByRole('link', { name: 'Analysis' })).toHaveAttribute(
      'href',
      '/supplier?view=analysis',
    );
    expect(screen.getByRole('link', { name: 'Analysis' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});
