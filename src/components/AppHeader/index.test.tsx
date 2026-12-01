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
    renderWithIntl(
      <AppHeader title="Sales" viewer={adminViewer} showAskAi={false} />,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Sales' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Hoa Mai Store · Hoa Mai TikTok, Hoa Mai Shopee'),
    ).toBeInTheDocument();
  });

  it('should say when the Business has no shop yet', () => {
    renderWithIntl(
      <AppHeader
        title="Sales"
        viewer={{ ...adminViewer, shops: [] }}
        showAskAi={false}
      />,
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
        showAskAi={false}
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
        showAskAi={false}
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

  it('should hide the Ask AI button when not allowed', () => {
    renderWithIntl(
      <AppHeader title="Sales" viewer={adminViewer} showAskAi={false} />,
    );

    expect(
      screen.queryByRole('button', { name: /Ask AI/ }),
    ).not.toBeInTheDocument();
  });

  it('should show the Ask AI button when allowed, marked coming soon', () => {
    renderWithIntl(<AppHeader title="Sales" viewer={adminViewer} showAskAi />);

    const ai = screen.getByRole('button', { name: /Ask AI/ });
    expect(ai).toBeDisabled();
    expect(ai).toHaveAttribute('title', 'Coming soon');
  });

  it('should open the menu from the menu button', async () => {
    const onMenuClick = vi.fn();
    renderWithIntl(
      <AppHeader
        title="Sales"
        viewer={adminViewer}
        showAskAi={false}
        onMenuClick={onMenuClick}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));

    expect(onMenuClick).toHaveBeenCalledOnce();
  });

  it('should hide the menu button from the sidebar width up', () => {
    renderWithIntl(
      <AppHeader title="Sales" viewer={adminViewer} showAskAi={false} />,
    );

    expect(screen.getByRole('button', { name: 'Open menu' })).toHaveClass(
      'md:hidden',
    );
  });

  it('should end the header with the language switch', () => {
    renderWithIntl(
      <AppHeader
        title="Sales"
        viewer={adminViewer}
        showAskAi
        actions={<button type="button">Export</button>}
      />,
    );

    const buttons = screen.getAllByRole('button');
    expect(buttons.at(-1)).toHaveAccessibleName('Switch language');
    expect(buttons.at(-1)).toHaveTextContent('VI');
  });

  it('should offer the theme switch next to the language switch', () => {
    renderWithIntl(
      <AppHeader title="Sales" viewer={adminViewer} showAskAi={false} />,
    );

    expect(
      screen.getByRole('button', { name: 'Switch theme' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Switch language' }),
    ).toBeInTheDocument();
  });
});
