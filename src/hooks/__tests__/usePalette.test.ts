import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePalette } from '../usePalette';

const root = document.documentElement;

beforeEach(() => {
  localStorage.clear();
  root.setAttribute('data-primary', 'orange');
  root.setAttribute('data-secondary', 'neutral');
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('usePalette', () => {
  it('should read the colors set on the page', () => {
    root.setAttribute('data-primary', 'blue');
    root.setAttribute('data-secondary', 'yellow');

    const { result } = renderHook(() => usePalette());

    expect(result.current.primary).toBe('blue');
    expect(result.current.secondary).toBe('yellow');
  });

  it('should fall back to the defaults for a missing or unknown color', () => {
    root.removeAttribute('data-primary');
    root.setAttribute('data-secondary', 'orange');

    const { result } = renderHook(() => usePalette());

    expect(result.current.primary).toBe('orange');
    expect(result.current.secondary).toBe('neutral');
  });

  it('should set and remember the primary color', async () => {
    const { result } = renderHook(() => usePalette());

    await act(async () => result.current.setPrimary('yellow'));

    expect(root.getAttribute('data-primary')).toBe('yellow');
    expect(localStorage.getItem('tt-primary')).toBe('yellow');
    expect(result.current.primary).toBe('yellow');
  });

  it('should set and remember the secondary color', async () => {
    const { result } = renderHook(() => usePalette());

    await act(async () => result.current.setSecondary('blue'));

    expect(root.getAttribute('data-secondary')).toBe('blue');
    expect(localStorage.getItem('tt-secondary')).toBe('blue');
    expect(result.current.secondary).toBe('blue');
  });

  it('should follow a color changed elsewhere on the page', async () => {
    const { result } = renderHook(() => usePalette());

    act(() => root.setAttribute('data-primary', 'blue'));

    await waitFor(() => expect(result.current.primary).toBe('blue'));
  });

  it('should still switch when the browser blocks storage', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { result } = renderHook(() => usePalette());

    await act(async () => result.current.setPrimary('blue'));

    expect(root.getAttribute('data-primary')).toBe('blue');
    expect(result.current.primary).toBe('blue');
  });
});
