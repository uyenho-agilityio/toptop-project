import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { ComingSoon } from '.';

afterEach(cleanup);

describe('ComingSoon', () => {
  it('names the page and says it is coming soon', () => {
    renderWithIntl(<ComingSoon title="Sales" />);

    expect(
      screen.getByRole('heading', { level: 2, name: 'Sales' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Coming soon')).toBeInTheDocument();
  });

  it('follows the active language', () => {
    renderWithIntl(<ComingSoon title="Bán hàng" />, 'vi');

    expect(screen.getByText('Sắp ra mắt')).toBeInTheDocument();
  });

  it('applies a passed className', () => {
    renderWithIntl(<ComingSoon title="Sales" className="custom-class" />);

    expect(
      screen.getByRole('heading', { name: 'Sales' }).parentElement,
    ).toHaveClass('custom-class');
  });
});
