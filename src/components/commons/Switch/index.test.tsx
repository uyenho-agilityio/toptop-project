import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Switch } from '.';

afterEach(cleanup);

describe('Switch', () => {
  it('should be a switch that reports whether it is on', () => {
    render(<Switch isChecked aria-label="Shop status" />);

    expect(screen.getByRole('switch', { name: 'Shop status' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('should run its action when it is pressed', async () => {
    const onClick = vi.fn();
    render(
      <Switch isChecked={false} aria-label="Shop status" onClick={onClick} />,
    );

    await userEvent.click(screen.getByRole('switch'));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('should run its action from the keyboard', async () => {
    const onClick = vi.fn();
    render(
      <Switch isChecked={false} aria-label="Shop status" onClick={onClick} />,
    );

    screen.getByRole('switch').focus();
    await userEvent.keyboard(' ');
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('should not run its action when it is disabled', async () => {
    const onClick = vi.fn();
    render(
      <Switch isChecked disabled aria-label="Shop status" onClick={onClick} />,
    );

    await userEvent.click(screen.getByRole('switch'));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('should be a plain button so it never submits a form by accident', () => {
    render(<Switch isChecked={false} aria-label="Shop status" />);

    expect(screen.getByRole('switch')).toHaveAttribute('type', 'button');
  });
});
