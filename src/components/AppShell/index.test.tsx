import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminViewer, renderWithIntl, userViewer } from '../__tests__/intl';
import { AppShell } from '.';

const segment = vi.hoisted(() => ({ current: 'sales' as string | null }));

vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useSelectedLayoutSegment: () => segment.current,
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => `/${segment.current ?? ''}`,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
}));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  // 10:00 on Nov 23, 2026 in Vietnam.
  vi.setSystemTime(new Date('2026-11-23T03:00:00Z'));
  segment.current = 'sales';
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const WEEK_VS_WEEK =
  'Nov 17, 2026 – Nov 23, 2026 vs Nov 10, 2026 – Nov 16, 2026';

const noop = async () => {};

describe('AppShell', () => {
  it('should render the page with the active module as the title', () => {
    renderWithIntl(
      <AppShell viewer={adminViewer} signOutAction={noop}>
        <p>page content</p>
      </AppShell>,
    );

    expect(screen.getByText('page content')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Sales' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sales' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('should use Settings as the title on the Settings page', () => {
    segment.current = 'settings';
    renderWithIntl(
      <AppShell viewer={adminViewer} signOutAction={noop}>
        <p>page content</p>
      </AppShell>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Settings' }),
    ).toBeInTheDocument();
  });

  it('should use Settings as the title on the Members page', () => {
    segment.current = 'members';
    renderWithIntl(
      <AppShell viewer={adminViewer} signOutAction={noop}>
        <p>page content</p>
      </AppShell>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Settings' }),
    ).toBeInTheDocument();
  });

  it('should show Ask AI to an Admin only', () => {
    renderWithIntl(
      <AppShell viewer={userViewer(['sales'])} signOutAction={noop}>
        <p>page content</p>
      </AppShell>,
    );

    expect(
      screen.queryByRole('button', { name: /Ask AI/ }),
    ).not.toBeInTheDocument();
  });

  it('should show the Ask AI button to an Admin, in the bottom-right corner', () => {
    renderWithIntl(
      <AppShell viewer={adminViewer} signOutAction={noop}>
        <p>page content</p>
      </AppShell>,
    );

    const button = screen.getByRole('button', { name: /Ask AI/ });
    expect(button.parentElement).toHaveClass('fixed', 'bottom-6', 'right-6');
  });

  it('should show the shell with an empty state to a User with no module', () => {
    segment.current = null;
    renderWithIntl(
      <AppShell viewer={userViewer([])} signOutAction={noop}>
        <p>page content</p>
      </AppShell>,
    );

    expect(screen.queryByText('page content')).not.toBeInTheDocument();
    expect(screen.getByText('No access yet')).toBeInTheDocument();
    expect(
      screen.getByText('Ask your Admin to give you access to a module.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Minh Tran')).toBeInTheDocument();
  });

  it('should keep the fixed sidebar for wide screens only', () => {
    renderWithIntl(
      <AppShell viewer={adminViewer} signOutAction={noop}>
        <p>page content</p>
      </AppShell>,
    );

    const aside = screen.getByRole('complementary');
    expect(aside).toHaveClass('hidden', 'md:flex');
  });

  it('should open the menu in a drawer and close it when an item is chosen', async () => {
    renderWithIntl(
      <AppShell viewer={adminViewer} signOutAction={noop}>
        <p>page content</p>
      </AppShell>,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));

    const drawer = screen.getByRole('dialog', { name: 'Main menu' });
    await userEvent.click(
      within(drawer).getByRole('link', { name: 'Finance' }),
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('should run the sign-out action it is given from the sidebar', async () => {
    const signOutAction = vi.fn(async () => {});
    renderWithIntl(
      <AppShell viewer={adminViewer} signOutAction={signOutAction}>
        <p>page content</p>
      </AppShell>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(signOutAction).toHaveBeenCalledOnce();
  });

  it('should title the profile page "Profile"', () => {
    segment.current = 'profile';
    renderWithIntl(
      <AppShell viewer={adminViewer} signOutAction={noop}>
        <p>profile content</p>
      </AppShell>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Profile' }),
    ).toBeInTheDocument();
  });

  it('should close the drawer with its close button', async () => {
    renderWithIntl(
      <AppShell viewer={adminViewer} signOutAction={noop}>
        <p>page content</p>
      </AppShell>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    await userEvent.click(screen.getByRole('button', { name: 'Close menu' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each(['overview', 'sales', 'marketing', 'finance', 'supplier'])(
    'should show the period filter in the header and in the page once each on %s',
    module => {
      segment.current = module;
      renderWithIntl(
        <AppShell viewer={adminViewer} signOutAction={noop}>
          <p>page content</p>
        </AppShell>,
      );

      // One filter for each layout: the header from xl up, the page below xl.
      const [inHeader, inPage] = screen.getAllByRole('group', {
        name: 'Period',
      });
      expect(screen.getAllByRole('group', { name: 'Period' })).toHaveLength(2);
      // The header copy sits under the xl:block header slot, the page copy under xl:hidden.
      expect(inHeader.closest('[class*="xl:block"]')).not.toBeNull();
      expect(inPage.closest('[class*="xl:hidden"]')).not.toBeNull();
      // The compared period follows the filter: in the header from xl up, and
      // whole in the page below xl, where the header has no room for it.
      const [compareInHeader, compareInPage] =
        screen.getAllByText(WEEK_VS_WEEK);
      expect(screen.getAllByText(WEEK_VS_WEEK)).toHaveLength(2);
      expect(compareInHeader).toHaveClass('hidden', 'xl:block');
      expect(compareInPage).not.toHaveClass('hidden');
      expect(inPage.parentElement).toContainElement(compareInPage);
    },
  );

  it.each(['inventory', 'tax', 'reports', 'settings'])(
    'should show no period filter on %s',
    module => {
      segment.current = module;
      renderWithIntl(
        <AppShell viewer={adminViewer} signOutAction={noop}>
          <p>page content</p>
        </AppShell>,
      );

      expect(
        screen.queryByRole('group', { name: 'Period' }),
      ).not.toBeInTheDocument();
      expect(screen.queryByText(WEEK_VS_WEEK)).not.toBeInTheDocument();
    },
  );

  it('should apply a passed className', () => {
    const { container } = renderWithIntl(
      <AppShell
        viewer={adminViewer}
        signOutAction={noop}
        className="custom-class"
      >
        <p>page content</p>
      </AppShell>,
    );

    expect(container.firstElementChild).toHaveClass('custom-class');
  });

  describe('connection notice (T-36, Q-CON-6)', () => {
    const withIssues = {
      ...adminViewer,
      connectionIssueShops: ['Hoa Mai TikTok'],
    };

    it('should show the notice above the page to an Admin while a connection has an issue', () => {
      renderWithIntl(
        <AppShell viewer={withIssues} signOutAction={noop}>
          <p>page content</p>
        </AppShell>,
      );

      expect(
        screen.getByRole('link', { name: 'Open Settings > Shops' }),
      ).toBeInTheDocument();
      expect(screen.getByText('page content')).toBeInTheDocument();
    });

    it('should not show the notice to a User, even when the viewer carries an issue', () => {
      renderWithIntl(
        <AppShell
          viewer={{
            ...userViewer(['sales']),
            connectionIssueShops: ['Hoa Mai TikTok'],
          }}
          signOutAction={noop}
        >
          <p>page content</p>
        </AppShell>,
      );

      expect(
        screen.queryByRole('link', { name: 'Open Settings > Shops' }),
      ).toBeNull();
    });

    it('should not show the notice when no connection has an issue', () => {
      renderWithIntl(
        <AppShell viewer={adminViewer} signOutAction={noop}>
          <p>page content</p>
        </AppShell>,
      );

      expect(
        screen.queryByRole('link', { name: 'Open Settings > Shops' }),
      ).toBeNull();
    });
  });
});
