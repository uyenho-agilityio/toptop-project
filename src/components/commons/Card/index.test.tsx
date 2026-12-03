import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Card } from '.';

afterEach(cleanup);

describe('Card', () => {
  it('should render its content', () => {
    render(<Card>Card content</Card>);

    expect(screen.getByText('Card content')).toBeInTheDocument();
  });

  it('should render a notice card as a section named by its heading', () => {
    render(
      <Card variant="notice" aria-labelledby="notice-title">
        <h1 id="notice-title">No access yet</h1>
      </Card>,
    );

    expect(
      screen.getByRole('region', { name: 'No access yet' }),
    ).toBeInTheDocument();
  });

  it('should be a rounded surface with md padding by default', () => {
    render(<Card>Card content</Card>);

    expect(screen.getByText('Card content')).toHaveClass(
      'rounded-xl',
      'bg-surface',
      'border-border',
      'shadow-sm',
      'p-xl',
    );
  });

  it.each([
    ['sm', 'p-lg'],
    ['lg', 'p-2xl'],
  ] as const)('should take its padding from size %s', (size, padding) => {
    render(<Card size={size}>Card content</Card>);

    expect(screen.getByText('Card content')).toHaveClass(padding);
  });

  it('should apply a passed className', () => {
    render(<Card className="custom-class">Card content</Card>);

    expect(screen.getByText('Card content')).toHaveClass('custom-class');
  });
});
