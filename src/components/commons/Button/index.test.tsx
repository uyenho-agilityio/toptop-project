import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button } from '.';

afterEach(cleanup);

describe('Button', () => {
  it('should run its action on click', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('should be a plain button by default so it never submits a form by accident', () => {
    render(<Button>Save</Button>);

    expect(screen.getByRole('button')).toHaveAttribute('type', 'button');
  });

  it('should submit its form when it is a submit button', async () => {
    const onSubmit = vi.fn((event: Event) => event.preventDefault());
    render(
      <form onSubmit={e => onSubmit(e.nativeEvent)}>
        <Button type="submit" variant="outline" size="sm">
          Sign out
        </Button>
      </form>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it('should be disabled and show a loading indicator while loading', async () => {
    const onClick = vi.fn();
    render(
      <Button isLoading loadingLabel="Saving" onClick={onClick}>
        Save
      </Button>,
    );

    const button = screen.getByRole('button', { name: /Save/ });
    expect(button).toBeDisabled();
    expect(screen.getByRole('status', { name: 'Saving' })).toBeInTheDocument();
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('should be a primary solid md button by default', () => {
    render(<Button>Save</Button>);

    const button = screen.getByRole('button');
    expect(button).toHaveClass('bg-primary', 'text-primary-foreground');
    expect(button).toHaveClass('h-control-md', 'rounded-md');
  });

  it('should paint the variant and fill it is given', () => {
    render(
      <Button variant="error" fill="soft">
        Remove
      </Button>,
    );

    expect(screen.getByRole('button')).toHaveClass(
      'bg-error-soft',
      'text-error-text',
    );
  });

  it.each([
    ['xs', 'h-control-xs'],
    ['sm', 'h-control-sm'],
    ['lg', 'h-control-lg'],
    ['xl', 'h-control-xl'],
  ] as const)('should be %s high from the size prop', (size, height) => {
    render(<Button size={size}>Save</Button>);

    expect(screen.getByRole('button')).toHaveClass(height);
  });

  // Temporary: features still pass variant="outline" or "ghost" (see Button).
  it.each(['outline', 'ghost'] as const)(
    'should read the old %s variant as a secondary fill',
    fill => {
      render(<Button variant={fill}>Back</Button>);

      expect(screen.getByRole('button')).toHaveClass('text-secondary-text');
      expect(screen.getByRole('button')).toHaveClass('bg-transparent');
    },
  );

  it('should apply a passed className', () => {
    render(<Button className="custom-class">Save</Button>);

    expect(screen.getByRole('button')).toHaveClass('custom-class');
  });
});
