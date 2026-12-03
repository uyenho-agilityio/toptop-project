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
  it('should offer orange, yellow and blue as the main color', () => {
    renderWithIntl(<ColorSwitch />, 'en');

    const group = screen.getByRole('group', { name: 'Main color' });
    expect(
      within(group)
        .getAllByRole('button')
        .map(button => button.getAttribute('aria-label')),
    ).toEqual(['Orange', 'Yellow', 'Blue']);
  });

  it('should offer neutral, yellow and blue as the accent color', () => {
    renderWithIntl(<ColorSwitch />, 'en');

    const group = screen.getByRole('group', { name: 'Accent color' });
    expect(
      within(group)
        .getAllByRole('button')
        .map(button => button.getAttribute('aria-label')),
    ).toEqual(['Neutral', 'Yellow', 'Blue']);
  });

  it('should be labeled in Vietnamese', () => {
    renderWithIntl(<ColorSwitch />, 'vi');

    expect(swatch('Màu chủ đạo', 'Cam')).toBeInTheDocument();
    expect(swatch('Màu phụ', 'Trung tính')).toBeInTheDocument();
  });

  it('should mark the current colors as pressed', () => {
    root.setAttribute('data-primary', 'blue');
    renderWithIntl(<ColorSwitch />, 'en');

    expect(swatch('Main color', 'Blue')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(swatch('Main color', 'Orange')).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(swatch('Accent color', 'Neutral')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('should switch and remember the main color on click', async () => {
    renderWithIntl(<ColorSwitch />, 'en');

    await userEvent.click(swatch('Main color', 'Yellow'));

    expect(root.getAttribute('data-primary')).toBe('yellow');
    expect(localStorage.getItem('tt-primary')).toBe('yellow');
    expect(swatch('Main color', 'Yellow')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('should switch and remember the accent color on click', async () => {
    renderWithIntl(<ColorSwitch />, 'en');

    await userEvent.click(swatch('Accent color', 'Blue'));

    expect(root.getAttribute('data-secondary')).toBe('blue');
    expect(localStorage.getItem('tt-secondary')).toBe('blue');
    expect(swatch('Accent color', 'Blue')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('should paint each swatch with its palette color', () => {
    renderWithIntl(<ColorSwitch />, 'en');

    expect(swatch('Main color', 'Orange')).toHaveClass('bg-(--palette-orange)');
    expect(swatch('Accent color', 'Neutral')).toHaveClass(
      'bg-(--palette-neutral)',
    );
  });
});
