import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Textarea } from '.';

afterEach(cleanup);

describe('Textarea', () => {
  it('should be named by its label', () => {
    render(
      <>
        <label htmlFor="note">Note</label>
        <Textarea id="note" />
      </>,
    );

    expect(screen.getByRole('textbox', { name: 'Note' })).toBeInTheDocument();
  });

  it('should report what is typed', async () => {
    const onChange = vi.fn();
    render(<Textarea aria-label="Note" onChange={onChange} />);

    await userEvent.type(screen.getByRole('textbox'), 'ab');
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('textbox')).toHaveValue('ab');
  });

  it('should fill the width of its container and keep the theme border', () => {
    render(<Textarea aria-label="Note" />);

    expect(screen.getByRole('textbox')).toHaveClass(
      'w-full',
      'rounded-md',
      'border-border',
    );
  });

  it('should mark an invalid value with the error border', () => {
    render(<Textarea aria-label="Note" aria-invalid />);

    expect(screen.getByRole('textbox')).toHaveClass(
      'aria-invalid:border-error',
    );
    expect(screen.getByRole('textbox')).toBeInvalid();
  });

  it('should add the caller class to the field', () => {
    render(<Textarea aria-label="Note" className="sm:w-72" />);

    expect(screen.getByRole('textbox')).toHaveClass('sm:w-72');
  });
});
