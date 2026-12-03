import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Input } from '.';

afterEach(cleanup);

describe('Input', () => {
  it('should be named by its label', () => {
    render(
      <>
        <label htmlFor="email">Email</label>
        <Input id="email" type="email" />
      </>,
    );

    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveAttribute(
      'type',
      'email',
    );
  });

  it('should report what is typed', async () => {
    const onChange = vi.fn();
    render(<Input aria-label="Email" onChange={onChange} />);

    await userEvent.type(screen.getByRole('textbox'), 'a@b.vn');
    expect(onChange).toHaveBeenCalledTimes(6);
    expect(screen.getByRole('textbox')).toHaveValue('a@b.vn');
  });

  it('should be md high and rounded like a control by default', () => {
    render(<Input aria-label="Email" />);

    expect(screen.getByRole('textbox')).toHaveClass(
      'h-control-md',
      'rounded-md',
      'border-border',
    );
  });

  it.each([
    ['sm', 'h-control-sm'],
    ['lg', 'h-control-lg'],
  ] as const)('should be %s high from the size prop', (size, height) => {
    render(<Input aria-label="Email" size={size} />);

    expect(screen.getByRole('textbox')).toHaveClass(height);
  });

  it('should mark an invalid value with the error border', () => {
    render(<Input aria-label="Email" aria-invalid />);

    expect(screen.getByRole('textbox')).toHaveClass(
      'aria-invalid:border-error',
    );
    expect(screen.getByRole('textbox')).toBeInvalid();
  });

  it('should keep a read-only value', () => {
    render(<Input aria-label="Link" readOnly value="https://toptop.vn" />);

    expect(screen.getByRole('textbox')).toHaveAttribute('readonly');
  });

  it('should apply a passed className', () => {
    render(<Input aria-label="Email" className="custom-class" />);

    expect(screen.getByRole('textbox')).toHaveClass('custom-class');
  });
});
