import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderWithIntl } from '../../__tests__/intl';
import { Tabs } from '.';

const items = [
  { key: 'overview', label: 'Overview', href: '/sales?view=overview' },
  { key: 'orders', label: 'Orders', href: '/sales?view=orders' },
];

afterEach(cleanup);

describe('Tabs', () => {
  it('should mark the open tab as the current page', () => {
    renderWithIntl(<Tabs items={items} activeKey="orders" />);

    expect(screen.getByRole('link', { name: 'Orders' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'Overview' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('should link each tab to its own address', () => {
    renderWithIntl(<Tabs items={items} activeKey="overview" />);

    expect(screen.getByRole('link', { name: 'Orders' })).toHaveAttribute(
      'href',
      expect.stringContaining('view=orders'),
    );
  });
});
