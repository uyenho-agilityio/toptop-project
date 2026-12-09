import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { AppHeader } from '.';

vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => '/sales',
}));

afterEach(cleanup);

describe('AppHeader', () => {
  it('should show the page title and no Business line under it', () => {
    renderWithIntl(<AppHeader title="Sales" />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Sales' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Hoa Mai/)).not.toBeInTheDocument();
  });

  it('should render the filter and actions slots', () => {
    renderWithIntl(
      <AppHeader
        title="Sales"
        filter={<span>period filter</span>}
        actions={<button type="button">Export</button>}
      />,
    );

    expect(screen.getByText('period filter')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export' })).toBeInTheDocument();
  });

  it('should reserve a line under the title and centre the title with it as one block', () => {
    renderWithIntl(
      <AppHeader title="Sales" context={<span>compared period</span>} />,
    );

    const title = screen.getByRole('heading', { level: 1, name: 'Sales' });
    const slot = screen.getByText('compared period').parentElement;
    expect(slot).toHaveClass('h-lg', 'mt-sm');
    expect(title.parentElement).toHaveClass(
      'flex',
      'flex-col',
      'justify-center',
    );
    // A spacer as tall as the line and its gap sits above the title, so the
    // title keeps its place on a page with no comparison line.
    expect(title.previousElementSibling).toHaveClass('h-lg', 'mb-sm');
    expect(title.compareDocumentPosition(slot as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('should set the title at xl so it reads as the page heading', () => {
    renderWithIntl(<AppHeader title="Sales" />);

    expect(screen.getByRole('heading', { level: 1 })).toHaveClass('text-xl');
  });

  it('should give the title a line tall enough for Vietnamese marks', () => {
    renderWithIntl(<AppHeader title="Tổng quan" />);

    // The title hides its overflow, so a line as tall as the font
    // (leading-none) cuts the marks above letters like "ổ".
    const title = screen.getByRole('heading', { level: 1 });
    expect(title).toHaveClass('leading-tight');
    expect(title).not.toHaveClass('leading-none');
  });

  it('should keep one fixed height and one row, so tabs do not move it', () => {
    renderWithIntl(<AppHeader title="Sales" />);

    expect(screen.getByRole('banner')).toHaveClass('h-header', 'flex-nowrap');
  });

  it('should show the filter in the header from the xl breakpoint up only', () => {
    renderWithIntl(
      <AppHeader title="Sales" filter={<span>period filter</span>} />,
    );

    expect(screen.getByText('period filter').parentElement).toHaveClass(
      'hidden',
      'xl:block',
    );
  });

  it('should not show an Ask AI button in the header; it floats in the corner', () => {
    renderWithIntl(<AppHeader title="Sales" />);

    expect(
      screen.queryByRole('button', { name: /Ask AI/ }),
    ).not.toBeInTheDocument();
  });

  it('should open the menu from the menu button', async () => {
    const onMenuClick = vi.fn();
    renderWithIntl(<AppHeader title="Sales" onMenuClick={onMenuClick} />);

    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));

    expect(onMenuClick).toHaveBeenCalledOnce();
  });

  it('should hide the menu button from the sidebar width up', () => {
    renderWithIntl(<AppHeader title="Sales" />);

    expect(screen.getByRole('button', { name: 'Open menu' })).toHaveClass(
      'md:hidden',
    );
  });

  it('should end the header with the language switch', () => {
    renderWithIntl(
      <AppHeader
        title="Sales"
        actions={<button type="button">Export</button>}
      />,
    );

    const buttons = screen.getAllByRole('button');
    expect(buttons.at(-1)).toHaveAccessibleName('Switch language');
    expect(buttons.at(-1)).toHaveTextContent('VI');
  });

  it('should offer the theme switch next to the language switch', () => {
    renderWithIntl(<AppHeader title="Sales" />);

    expect(
      screen.getByRole('button', { name: 'Switch theme' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Switch language' }),
    ).toBeInTheDocument();
  });
});
