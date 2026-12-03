import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { ColorSwitch } from '.';

const root = document.documentElement;

const swatch = (group: string, color: string) =>
  within(screen.getByRole('group', { name: group })).getByRole('button', {
    name: color,
  });

beforeEach(() => {
  localStorage.clear();
  root.setAttribute('data-primary', 'orange');
  root.setAttribute('data-secondary', 'neutral');
});
afterEach(cleanup);

describe('ColorSwitch', () => {
  it('should offer orange, yellow and blue as the primary color', () => {
    renderWithIntl(<ColorSwitch />, 'en');

    const group = screen.getByRole('group', { name: 'Primary color' });
    expect(
      within(group)
        .getAllByRole('button')
        .map(button => button.getAttribute('aria-label')),
    ).toEqual(['Orange', 'Yellow', 'Blue']);
  });

  it('should offer neutral, yellow and blue as the secondary color', () => {
    renderWithIntl(<ColorSwitch />, 'en');

    const group = screen.getByRole('group', { name: 'Secondary color' });
    expect(
      within(group)
        .getAllByRole('button')
        .map(button => button.getAttribute('aria-label')),
    ).toEqual(['Neutral', 'Yellow', 'Blue']);
  });

  it('should be labeled in Vietnamese', () => {
    renderWithIntl(<ColorSwitch />, 'vi');

    expect(swatch('Màu chính', 'Cam')).toBeInTheDocument();
    expect(swatch('Màu phụ', 'Trung tính')).toBeInTheDocument();
  });

  it('should mark the current colors as pressed', () => {
    root.setAttribute('data-primary', 'blue');
    renderWithIntl(<ColorSwitch />, 'en');

    expect(swatch('Primary color', 'Blue')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(swatch('Primary color', 'Orange')).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(swatch('Secondary color', 'Neutral')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('should switch and remember the primary color on click', async () => {
    renderWithIntl(<ColorSwitch />, 'en');

    await userEvent.click(swatch('Primary color', 'Yellow'));

    expect(root.getAttribute('data-primary')).toBe('yellow');
    expect(localStorage.getItem('tt-primary')).toBe('yellow');
    expect(swatch('Primary color', 'Yellow')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('should switch and remember the secondary color on click', async () => {
    renderWithIntl(<ColorSwitch />, 'en');

    await userEvent.click(swatch('Secondary color', 'Blue'));

    expect(root.getAttribute('data-secondary')).toBe('blue');
    expect(localStorage.getItem('tt-secondary')).toBe('blue');
    expect(swatch('Secondary color', 'Blue')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('should paint each swatch with its palette color', () => {
    renderWithIntl(<ColorSwitch />, 'en');

    expect(swatch('Primary color', 'Orange')).toHaveClass(
      'bg-(--palette-orange)',
    );
    expect(swatch('Secondary color', 'Neutral')).toHaveClass(
      'bg-(--palette-neutral)',
    );
  });
});
