import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Alert } from '.';

afterEach(cleanup);

const icon = <svg data-testid="icon" />;

describe('Alert', () => {
  it('should announce its message as an alert', () => {
    render(<Alert>Sign-in failed</Alert>);

    expect(screen.getByRole('alert')).toHaveTextContent('Sign-in failed');
  });

  it('should be a soft warning by default', () => {
    render(<Alert>Sign-in failed</Alert>);

    expect(screen.getByRole('alert')).toHaveClass(
      'bg-warning-soft',
      'text-warning-text',
      'rounded-md',
    );
  });

  it('should paint the variant and fill it is given', () => {
    render(
      <Alert variant="error" fill="outline">
        Could not save
      </Alert>,
    );

    expect(screen.getByRole('alert')).toHaveClass(
      'border-error',
      'text-error-text',
    );
  });

  it('should show the icon it is given, hidden from screen readers', () => {
    render(<Alert icon={icon}>Sign-in failed</Alert>);

    const shown = screen.getByTestId('icon');
    expect(shown).toBeInTheDocument();
    expect(shown.parentElement).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('alert')).toHaveAccessibleName('');
  });

  it('should take a quieter role when it is given one', () => {
    render(<Alert role="status">Saved</Alert>);

    expect(screen.getByRole('status')).toHaveTextContent('Saved');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('should take its padding and text from the size', () => {
    render(<Alert size="sm">Sign-in failed</Alert>);

    expect(screen.getByRole('alert')).toHaveClass('p-sm', 'text-xs');
  });

  it('should apply a passed className', () => {
    render(<Alert className="custom-class">Sign-in failed</Alert>);

    expect(screen.getByRole('alert')).toHaveClass('custom-class');
  });
});
