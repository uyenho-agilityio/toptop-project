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
  it('should show the chosen option and list every option when opened', async () => {
    const user = userEvent.setup();
    render(
      <Select
        aria-label="Platform"
        value="shopee"
        onChange={vi.fn()}
        options={options}
      />,
    );

    const trigger = screen.getByRole('combobox', { name: 'Platform' });
    expect(trigger).toHaveTextContent('Shopee');
    await user.click(trigger);
    expect(
      screen.getByRole('option', { name: 'All platforms' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Shopee' })).toBeInTheDocument();
  });

  it('should pass the chosen value to onChange', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Select
        aria-label="Platform"
        value=""
        onChange={onChange}
        options={options}
      />,
    );

    await user.click(screen.getByRole('combobox', { name: 'Platform' }));
    await user.click(screen.getByRole('option', { name: 'Shopee' }));

    expect(onChange).toHaveBeenCalledWith('shopee');
  });

  it('should pass an empty value to onChange for the option with an empty value', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Select
        aria-label="Platform"
        value="shopee"
        onChange={onChange}
        options={options}
      />,
    );

    await user.click(screen.getByRole('combobox', { name: 'Platform' }));
    await user.click(screen.getByRole('option', { name: 'All platforms' }));

    expect(onChange).toHaveBeenCalledWith('');
  });

  it('should not open when disabled', async () => {
    const user = userEvent.setup();
    render(
      <Select
        aria-label="Platform"
        value=""
        onChange={vi.fn()}
        options={options}
        disabled
      />,
    );

    await user.click(screen.getByRole('combobox', { name: 'Platform' }));

    expect(screen.queryByRole('option')).not.toBeInTheDocument();
  });

  it('should mark the trigger invalid and link its description', () => {
    render(
      <Select
        aria-label="Platform"
        value=""
        onChange={vi.fn()}
        options={options}
        aria-invalid
        aria-describedby="platform-hint"
      />,
    );

    const trigger = screen.getByRole('combobox', { name: 'Platform' });
    expect(trigger).toHaveAttribute('aria-invalid', 'true');
    expect(trigger).toHaveAttribute('aria-describedby', 'platform-hint');
  });

  it('should call onBlur when the trigger loses focus', async () => {
    const user = userEvent.setup();
    const onBlur = vi.fn();
    render(
      <>
        <Select
          aria-label="Platform"
          value=""
          onChange={vi.fn()}
          options={options}
          onBlur={onBlur}
        />
        <button type="button">Next</button>
      </>,
    );

    await user.click(screen.getByRole('combobox', { name: 'Platform' }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Next' }));

    expect(onBlur).toHaveBeenCalled();
  });

  it('should start from defaultValue when no value is given', async () => {
    const user = userEvent.setup();
    render(
      <Select
        aria-label="Platform"
        defaultValue="shopee"
        onChange={vi.fn()}
        options={options}
      />,
    );

    expect(
      screen.getByRole('combobox', { name: 'Platform' }),
    ).toHaveTextContent('Shopee');
    await user.click(screen.getByRole('combobox', { name: 'Platform' }));
    expect(screen.getByRole('option', { name: 'Shopee' })).toBeInTheDocument();
  });
});
