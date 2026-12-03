import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { adminViewer, renderWithIntl } from '../__tests__/intl';
import { AppHeader } from '.';

vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => '/sales',
}));

afterEach(cleanup);

describe('AppHeader', () => {
  it('should show the page title, the Business and its shops', () => {
    renderWithIntl(<AppHeader title="Sales" viewer={adminViewer} />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Sales' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Hoa Mai Store · Hoa Mai TikTok, Hoa Mai Shopee'),
    ).toBeInTheDocument();
  });

  it('should say when the Business has no shop yet', () => {
    renderWithIntl(
      <AppHeader title="Sales" viewer={{ ...adminViewer, shops: [] }} />,
    );

    expect(
      screen.getByText('Hoa Mai Store · No shops yet'),
    ).toBeInTheDocument();
  });

  it('should render the filter and actions slots', () => {
    renderWithIntl(
      <AppHeader
        title="Sales"
        viewer={adminViewer}

        filter={<span>period filter</span>}
        actions={<button type="button">Export</button>}
      />,
    );

    expect(screen.getByText('period filter')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export' })).toBeInTheDocument();
  });

  it('should show the context line between the title and the Business', () => {
    renderWithIntl(
      <AppHeader
        title="Sales"
        viewer={adminViewer}

        context={<span>compared period</span>}
      />,
    );

    const title = screen.getByRole('heading', { level: 1, name: 'Sales' });
    const context = screen.getByText('compared period');
    const business = screen.getByText(
      'Hoa Mai Store · Hoa Mai TikTok, Hoa Mai Shopee',
    );
    expect(title.compareDocumentPosition(context)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(context.compareDocumentPosition(business)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('should keep one fixed height and one row on wide screens, so tabs do not move it', () => {
    renderWithIntl(<AppHeader title="Sales" viewer={adminViewer} />);

    expect(screen.getByRole('banner')).toHaveClass(
      'h-header',
      'sm:flex-nowrap',
    );
  });

  it('should not show an Ask AI button in the header; it floats in the corner', () => {
    renderWithIntl(<AppHeader title="Sales" viewer={adminViewer} />);

    expect(
      screen.queryByRole('button', { name: /Ask AI/ }),
    ).not.toBeInTheDocument();
  });

  it('should open the menu from the menu button', async () => {
    const onMenuClick = vi.fn();
    renderWithIntl(
      <AppHeader
        title="Sales"
        viewer={adminViewer}

        onMenuClick={onMenuClick}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));

    expect(onMenuClick).toHaveBeenCalledOnce();
  });

  it('should hide the menu button from the sidebar width up', () => {
    renderWithIntl(<AppHeader title="Sales" viewer={adminViewer} />);

    expect(screen.getByRole('button', { name: 'Open menu' })).toHaveClass(
      'md:hidden',
    );
  });

  it('should end the header with the language switch', () => {
    renderWithIntl(
      <AppHeader
        title="Sales"
        viewer={adminViewer}
        actions={<button type="button">Export</button>}
      />,
    );

    const buttons = screen.getAllByRole('button');
    expect(buttons.at(-1)).toHaveAccessibleName('Switch language');
    expect(buttons.at(-1)).toHaveTextContent('VI');
  });

  it('should offer the theme switch next to the language switch', () => {
    renderWithIntl(<AppHeader title="Sales" viewer={adminViewer} />);

    expect(
      screen.getByRole('button', { name: 'Switch theme' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Switch language' }),
    ).toBeInTheDocument();
  });
});
