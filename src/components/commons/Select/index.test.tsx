import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Select } from '.';

afterEach(cleanup);

const options = [
  { value: '', label: 'All platforms' },
  { value: 'shopee', label: 'Shopee' },
];

describe('Select', () => {
  it('should list every option with its label', () => {
    render(
      <Select
        aria-label="Platform"
        value=""
        onChange={vi.fn()}
        options={options}
      />,
    );

    expect(
      screen.getByRole('combobox', { name: 'Platform' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Shopee' })).toHaveValue(
      'shopee',
    );
  });

  it('should pass the chosen value to onChange', async () => {
    const onChange = vi.fn();
    render(
      <Select
        aria-label="Platform"
        value=""
        onChange={onChange}
        options={options}
      />,
    );

    await userEvent.selectOptions(screen.getByRole('combobox'), 'shopee');

    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('should look like the period pill: rounded, one chevron, the theme border', () => {
    const { container } = render(
      <Select
        aria-label="Platform"
        value=""
        onChange={vi.fn()}
        options={options}
      />,
    );

    expect(screen.getByRole('combobox')).toHaveClass(
      'rounded-full',
      'appearance-none',
      'border-border',
    );
    expect(container.querySelectorAll('svg')).toHaveLength(1);
  });

  it('should show the pointer cursor on hover when it can be used', () => {
    render(
      <Select
        aria-label="Platform"
        value=""
        onChange={vi.fn()}
        options={options}
      />,
    );

    expect(screen.getByRole('combobox')).toHaveClass('cursor-pointer');
  });

  it('should be disabled when the caller disables it', () => {
    render(
      <Select
        aria-label="Shop"
        value=""
        onChange={vi.fn()}
        options={options}
        disabled
      />,
    );

    expect(screen.getByRole('combobox')).toBeDisabled();
  });
});
