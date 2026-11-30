import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getMenu } from '@/utils';
import { adminViewer, renderWithIntl, userViewer } from '../__tests__/intl';
import { Sidebar } from '.';

afterEach(cleanup);

const menuLinks = () =>
  within(screen.getByRole('navigation'))
    .getAllByRole('link')
    .map(link => link.textContent);

describe('Sidebar', () => {
  it('should show an Admin the 8 modules in order, then Settings', () => {
    renderWithIntl(
      <Sidebar viewer={adminViewer} menu={getMenu(adminViewer)} />,
    );

    expect(menuLinks()).toEqual([
      'Overview',
      'Sales',
      'Marketing',
      'Inventory',
      'Supplier',
      'Finance',
      'Tax',
      'Reports',
      'Settings',
    ]);
  });

  it('should show a User only the granted modules, never Tax, no Settings', () => {
    const viewer = userViewer(['sales', 'tax', 'reports']);
    renderWithIntl(<Sidebar viewer={viewer} menu={getMenu(viewer)} />);

    expect(menuLinks()).toEqual(['Sales', 'Reports']);
  });

  it('should link each item to its page and mark the active one', () => {
    renderWithIntl(
      <Sidebar
        viewer={adminViewer}
        menu={getMenu(adminViewer)}
        active="sales"
      />,
    );

    const sales = screen.getByRole('link', { name: 'Sales' });
    expect(sales).toHaveAttribute('href', '/en/sales');
    expect(sales).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Overview' })).not.toHaveAttribute(
      'aria-current',
    );
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute(
      'href',
      '/en/settings',
    );
  });

  it('should show the Business as display only, with the one-Business note', () => {
    renderWithIntl(
      <Sidebar viewer={adminViewer} menu={getMenu(adminViewer)} />,
    );

    expect(screen.getByText('Hoa Mai Store')).toBeInTheDocument();
    expect(
      screen.getByText('An account belongs to one Business for now.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Hoa Mai Store/ }),
    ).not.toBeInTheDocument();
  });

  it('should show the user profile last', () => {
    renderWithIntl(
      <Sidebar viewer={adminViewer} menu={getMenu(adminViewer)} />,
    );

    expect(screen.getByText('Lan Nguyen')).toBeInTheDocument();
    expect(screen.getByText('lan@example.com')).toBeInTheDocument();
  });

  it('should call onNavigate when an item is chosen', async () => {
    const onNavigate = vi.fn();
    renderWithIntl(
      <Sidebar
        viewer={adminViewer}
        menu={getMenu(adminViewer)}
        onNavigate={onNavigate}
      />,
    );

    await userEvent.click(screen.getByRole('link', { name: 'Sales' }));

    expect(onNavigate).toHaveBeenCalledOnce();
  });

  it('should follow the active language', () => {
    renderWithIntl(
      <Sidebar viewer={adminViewer} menu={getMenu(adminViewer)} />,
      'vi',
    );

    expect(menuLinks()).toEqual([
      'Tổng quan',
      'Bán hàng',
      'Marketing',
      'Kho hàng',
      'Nhà cung cấp',
      'Tài chính',
      'Thuế',
      'Báo cáo',
      'Cài đặt',
    ]);
  });

  it('should apply a passed className', () => {
    renderWithIntl(
      <Sidebar
        viewer={adminViewer}
        menu={getMenu(adminViewer)}
        className="custom-class"
      />,
    );

    expect(screen.getByRole('navigation').parentElement).toHaveClass(
      'custom-class',
    );
  });
});
