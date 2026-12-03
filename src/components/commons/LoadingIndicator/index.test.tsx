import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LoadingIndicator } from '.';

afterEach(cleanup);

describe('LoadingIndicator', () => {
  it('should announce loading with the given label', () => {
    render(<LoadingIndicator label="Loading" />);

    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
  });

  it('should keep its label at every size', () => {
    render(<LoadingIndicator label="Đang tải" size="lg" />);

    expect(
      screen.getByRole('status', { name: 'Đang tải' }),
    ).toBeInTheDocument();
  });

  it('should size the spinner from the icon scale, md by default', () => {
    const { rerender } = render(<LoadingIndicator label="Loading" />);
    expect(screen.getByRole('status').querySelector('svg')).toHaveClass(
      'size-icon-md',
    );

    rerender(<LoadingIndicator label="Loading" size="xl" />);
    expect(screen.getByRole('status').querySelector('svg')).toHaveClass(
      'size-icon-xl',
    );
  });

  it('should keep the current color unless a variant is given', () => {
    const { rerender } = render(<LoadingIndicator label="Loading" />);
    expect(screen.getByRole('status').querySelector('svg')).toHaveClass(
      'text-current',
    );

    rerender(<LoadingIndicator label="Loading" variant="primary" />);
    expect(screen.getByRole('status').querySelector('svg')).toHaveClass(
      'text-primary-text',
    );
  });

  it('should apply a passed className', () => {
    render(<LoadingIndicator label="Loading" className="custom-class" />);

    expect(screen.getByRole('status')).toHaveClass('custom-class');
  });
});
