import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { adminViewer, renderWithIntl } from '../__tests__/intl';
import { AppHeader } from '.';

afterEach(cleanup);

describe('AppHeader', () => {
  it('shows the page title, the Business and its shops', () => {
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

  it('says when the Business has no shop yet', () => {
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

  it('renders the filter and actions slots', () => {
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

  it('hides the AI Assistant button when not allowed', () => {
    renderWithIntl(
      <AppHeader title="Sales" viewer={adminViewer} showAskAi={false} />,
    );

    expect(
      screen.queryByRole('button', { name: /AI Assistant/ }),
    ).not.toBeInTheDocument();
  });

  it('shows the AI Assistant button when allowed, marked coming soon', () => {
    renderWithIntl(<AppHeader title="Sales" viewer={adminViewer} showAskAi />);

    const ai = screen.getByRole('button', { name: /AI Assistant/ });
    expect(ai).toBeDisabled();
    expect(ai).toHaveAttribute('title', 'Coming soon');
  });

  it('opens the menu from the menu button', async () => {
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

  it('hides the menu button from the sidebar width up', () => {
    renderWithIntl(
      <AppHeader title="Sales" viewer={adminViewer} showAskAi={false} />,
    );

    expect(screen.getByRole('button', { name: 'Open menu' })).toHaveClass(
      'md:hidden',
    );
  });
});
