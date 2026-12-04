import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getMenu } from '@/utils';
import { adminViewer, renderWithIntl, userViewer } from '../__tests__/intl';
import { Sidebar } from '.';

const url = vi.hoisted(() => ({ search: '' }));

vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useSearchParams: () => new URLSearchParams(url.search),
}));

beforeEach(() => {
  url.search = '';
});

afterEach(cleanup);

const noop = async () => {};

const menuLinks = () =>
  within(screen.getByRole('navigation'))
    .getAllByRole('link')
    .map(link => link.textContent);

describe('Sidebar', () => {
  it('should show an Admin the 8 modules in order, then Settings', () => {
    renderWithIntl(
      <Sidebar
        viewer={adminViewer}
        menu={getMenu(adminViewer)}
        signOutAction={noop}
      />,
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
    renderWithIntl(
      <Sidebar viewer={viewer} menu={getMenu(viewer)} signOutAction={noop} />,
    );

    expect(menuLinks()).toEqual(['Sales', 'Reports']);
  });

  it('should show the Business role under the name in the user row', () => {
    renderWithIntl(
      <Sidebar
        viewer={adminViewer}
        menu={getMenu(adminViewer)}
        signOutAction={noop}
      />,
    );

    const row = screen.getByRole('link', { name: /Lan Nguyen/ });
    expect(within(row).getByText('Admin')).toBeInTheDocument();
  });

  it('should show System Admin under the name for the System Admin', () => {
    const viewer = { ...adminViewer, isSystemAdmin: true, shops: [] };
    renderWithIntl(
      <Sidebar viewer={viewer} menu={getMenu(viewer)} signOutAction={noop} />,
    );

    const row = screen.getByRole('link', { name: /System Admin/ });
    expect(within(row).getByText('System Admin')).toBeInTheDocument();
  });

  it('should link each item to its page and mark the active one', () => {
    renderWithIntl(
      <Sidebar
        viewer={adminViewer}
        menu={getMenu(adminViewer)}
        active="sales"
        signOutAction={noop}
      />,
    );

    const sales = screen.getByRole('link', { name: 'Sales' });
    expect(sales).toHaveAttribute('href', '/sales');
    expect(sales).toHaveAttribute('aria-current', 'page');
    expect(sales).toHaveClass('bg-primary-soft', 'text-primary-text');
    const overview = screen.getByRole('link', { name: 'Overview' });
    expect(overview).not.toHaveAttribute('aria-current');
    expect(overview).toHaveClass('text-muted-foreground');
    expect(overview).not.toHaveClass('bg-primary-soft');
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute(
      'href',
      '/settings',
    );
  });

  it('should show the Business as display only, with the one-Business note', () => {
    renderWithIntl(
      <Sidebar
        viewer={adminViewer}
        menu={getMenu(adminViewer)}
        signOutAction={noop}
      />,
    );

    expect(screen.getByText('Hoa Mai Store')).toBeInTheDocument();
    expect(
      screen.getByText('An account belongs to one Business for now.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Hoa Mai Store/ }),
    ).not.toBeInTheDocument();
  });

  it('should link the user block to the profile page', () => {
    renderWithIntl(
      <Sidebar
        viewer={adminViewer}
        menu={getMenu(adminViewer)}
        signOutAction={noop}
      />,
    );

    expect(screen.getByRole('link', { name: /Lan Nguyen/ })).toHaveAttribute(
      'href',
      '/profile',
    );
  });

  it('should paint the avatar with the primary color, so it follows the theme', () => {
    renderWithIntl(
      <Sidebar
        viewer={adminViewer}
        menu={getMenu(adminViewer)}
        signOutAction={noop}
      />,
    );

    const avatar = screen
      .getByRole('link', { name: /Lan Nguyen/ })
      .querySelector('svg');
    expect(avatar).toHaveClass('bg-primary-soft', 'text-primary-text');
  });

  it('should show a sign-out icon on the user row that runs the given action', async () => {
    const signOutAction = vi.fn(async () => {});
    renderWithIntl(
      <Sidebar
        viewer={adminViewer}
        menu={getMenu(adminViewer)}
        signOutAction={signOutAction}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(signOutAction).toHaveBeenCalledOnce();
  });

  it('should show the user profile last', () => {
    renderWithIntl(
      <Sidebar
        viewer={adminViewer}
        menu={getMenu(adminViewer)}
        signOutAction={noop}
      />,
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
        signOutAction={noop}
      />,
    );

    await userEvent.click(screen.getByRole('link', { name: 'Sales' }));

    expect(onNavigate).toHaveBeenCalledOnce();
  });

  it('should follow the active language', () => {
    renderWithIntl(
      <Sidebar
        viewer={adminViewer}
        menu={getMenu(adminViewer)}
        signOutAction={noop}
      />,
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
        signOutAction={noop}
      />,
    );

    expect(screen.getByRole('navigation').parentElement).toHaveClass(
      'custom-class',
    );
  });

  it('should keep the period filter in the module links', () => {
    url.search = 'period=monthly';
    renderWithIntl(
      <Sidebar
        viewer={adminViewer}
        menu={getMenu(adminViewer)}
        signOutAction={noop}
      />,
    );

    expect(screen.getByRole('link', { name: 'Sales' })).toHaveAttribute(
      'href',
      '/sales?period=monthly',
    );
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute(
      'href',
      '/settings?period=monthly',
    );
  });

  it('should keep a custom range and the shop in the module links (T-23)', () => {
    url.search = 'period=custom&from=2026-11-01&to=2026-11-23&shop=a';
    renderWithIntl(
      <Sidebar
        viewer={adminViewer}
        menu={getMenu(adminViewer)}
        signOutAction={noop}
      />,
    );

    expect(screen.getByRole('link', { name: 'Finance' })).toHaveAttribute(
      'href',
      '/finance?period=custom&from=2026-11-01&to=2026-11-23&shop=a',
    );
  });
});
