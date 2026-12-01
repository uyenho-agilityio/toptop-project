import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { ThemeToggle } from '.';

beforeEach(() => {
  localStorage.clear();
  document.documentElement.setAttribute('data-theme', 'light');
});
afterEach(cleanup);

describe('ThemeToggle', () => {
  it('should be labeled in English', () => {
    renderWithIntl(<ThemeToggle />, 'en');

    expect(
      screen.getByRole('button', { name: 'Switch theme' }),
    ).toBeInTheDocument();
  });

  it('should be labeled in Vietnamese', () => {
    renderWithIntl(<ThemeToggle />, 'vi');

    expect(
      screen.getByRole('button', { name: 'Đổi giao diện' }),
    ).toBeInTheDocument();
  });

  it('should switch the theme and remember it on click', async () => {
    renderWithIntl(<ThemeToggle />, 'en');

    await userEvent.click(screen.getByRole('button', { name: 'Switch theme' }));

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem('tt-theme')).toBe('dark');
  });

  it('should render both icons and let CSS pick one', () => {
    const { container } = renderWithIntl(<ThemeToggle />, 'en');

    expect(container.querySelectorAll('svg')).toHaveLength(2);
  });

  it('should take a className for its place on the page', () => {
    renderWithIntl(<ThemeToggle className="absolute" />, 'en');

    expect(screen.getByRole('button', { name: 'Switch theme' })).toHaveClass(
      'absolute',
    );
  });
});
