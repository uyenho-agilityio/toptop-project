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

  it('should apply a passed className', () => {
    render(<LoadingIndicator label="Loading" className="custom-class" />);

    expect(screen.getByRole('status')).toHaveClass('custom-class');
  });
});
