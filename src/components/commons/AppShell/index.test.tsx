import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminViewer, renderWithIntl, userViewer } from '../__tests__/intl';
import { AppShell } from '.';

const segment = vi.hoisted(() => ({ current: 'sales' as string | null }));

vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useSelectedLayoutSegment: () => segment.current,
}));

beforeEach(() => {
  segment.current = 'sales';
});
afterEach(cleanup);

describe('AppShell', () => {
  it('should render the page with the active module as the title', () => {
    renderWithIntl(
      <AppShell viewer={adminViewer}>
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
      <AppShell viewer={adminViewer}>
        <p>page content</p>
      </AppShell>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Settings' }),
    ).toBeInTheDocument();
  });

  it('should show the AI Assistant to an Admin only', () => {
    renderWithIntl(
      <AppShell viewer={userViewer(['sales'])}>
        <p>page content</p>
      </AppShell>,
    );

    expect(
      screen.queryByRole('button', { name: /AI Assistant/ }),
    ).not.toBeInTheDocument();
  });

  it('should show the shell with an empty state to a User with no module', () => {
    segment.current = null;
    renderWithIntl(
      <AppShell viewer={userViewer([])}>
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
      <AppShell viewer={adminViewer}>
        <p>page content</p>
      </AppShell>,
    );

    const aside = screen.getByRole('complementary');
    expect(aside).toHaveClass('hidden', 'md:flex');
  });

  it('should open the menu in a drawer and close it when an item is chosen', async () => {
    renderWithIntl(
      <AppShell viewer={adminViewer}>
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

  it('should close the drawer with its close button', async () => {
    renderWithIntl(
      <AppShell viewer={adminViewer}>
        <p>page content</p>
      </AppShell>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    await userEvent.click(screen.getByRole('button', { name: 'Close menu' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('should apply a passed className', () => {
    const { container } = renderWithIntl(
      <AppShell viewer={adminViewer} className="custom-class">
        <p>page content</p>
      </AppShell>,
    );

    expect(container.firstElementChild).toHaveClass('custom-class');
  });
});
