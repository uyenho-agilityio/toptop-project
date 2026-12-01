import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ComingSoon } from '.';

afterEach(cleanup);

const texts = {
  status: 'Coming soon',
  body: 'This page is not ready yet. It opens when its module ships.',
};

describe('ComingSoon', () => {
  it('should name the page and say it is coming soon', () => {
    render(<ComingSoon title="Sales" {...texts} />);

    expect(
      screen.getByRole('heading', { level: 2, name: 'Sales' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Coming soon')).toBeInTheDocument();
    expect(screen.getByText(texts.body)).toBeInTheDocument();
  });

  it('should show the texts it is given, in any language', () => {
    render(<ComingSoon title="Bán hàng" status="Sắp ra mắt" body="Sắp có." />);

    expect(screen.getByText('Sắp ra mắt')).toBeInTheDocument();
  });

  it('should apply a passed className', () => {
    render(<ComingSoon title="Sales" {...texts} className="custom-class" />);

    expect(
      screen.getByRole('heading', { name: 'Sales' }).parentElement,
    ).toHaveClass('custom-class');
  });
});
