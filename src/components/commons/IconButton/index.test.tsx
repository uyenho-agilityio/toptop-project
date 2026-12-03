import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IconButton } from '.';

afterEach(cleanup);

const icon = <svg data-testid="icon" />;

describe('IconButton', () => {
  it('should name the button with the label it is given, for screen readers', () => {
    render(<IconButton label="Ask AI" icon={icon} />);

    expect(screen.getByRole('button', { name: 'Ask AI' })).toBeInTheDocument();
    expect(screen.getByTestId('icon')).toBeInTheDocument();
  });

  it('should be a round button', () => {
    render(<IconButton label="Ask AI" icon={icon} />);

    expect(screen.getByRole('button', { name: 'Ask AI' })).toHaveClass(
      'rounded-full',
    );
  });

  it('should pick the square size from the size prop', () => {
    const { rerender } = render(
      <IconButton label="Ask AI" icon={icon} size="sm" />,
    );
    expect(screen.getByRole('button', { name: 'Ask AI' })).toHaveClass(
      'size-control-sm',
    );

    rerender(<IconButton label="Ask AI" icon={icon} size="lg" />);
    expect(screen.getByRole('button', { name: 'Ask AI' })).toHaveClass(
      'size-control-lg',
    );
  });

  it('should be md by default', () => {
    render(<IconButton label="Ask AI" icon={icon} />);

    expect(screen.getByRole('button', { name: 'Ask AI' })).toHaveClass(
      'size-control-md',
    );
  });

  it('should be primary solid by default and take a variant and fill', () => {
    const { rerender } = render(<IconButton label="Ask AI" icon={icon} />);
    expect(screen.getByRole('button', { name: 'Ask AI' })).toHaveClass(
      'bg-primary',
      'text-primary-foreground',
    );

    rerender(
      <IconButton
        label="Ask AI"
        icon={icon}
        variant="secondary"
        fill="ghost"
      />,
    );
    expect(screen.getByRole('button', { name: 'Ask AI' })).toHaveClass(
      'bg-transparent',
      'text-secondary-text',
    );
  });

  it('should run the click handler it is given', async () => {
    const onClick = vi.fn();
    render(<IconButton label="Ask AI" icon={icon} onClick={onClick} />);

    await userEvent.click(screen.getByRole('button', { name: 'Ask AI' }));

    expect(onClick).toHaveBeenCalledOnce();
  });

  it('should be a plain button, so it never submits a form by accident', () => {
    render(<IconButton label="Ask AI" icon={icon} />);

    expect(screen.getByRole('button', { name: 'Ask AI' })).toHaveAttribute(
      'type',
      'button',
    );
  });

  it('should be disabled when it is given disabled', () => {
    render(<IconButton label="Ask AI" icon={icon} disabled />);

    expect(screen.getByRole('button', { name: 'Ask AI' })).toBeDisabled();
  });

  it('should show the title it is given on hover', () => {
    render(<IconButton label="Ask AI" icon={icon} title="Coming soon" />);

    expect(screen.getByRole('button', { name: 'Ask AI' })).toHaveAttribute(
      'title',
      'Coming soon',
    );
  });
});
