import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTheme } from '../useTheme';

const attribute = () => document.documentElement.getAttribute('data-theme');

beforeEach(() => {
  localStorage.clear();
  document.documentElement.setAttribute('data-theme', 'light');
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('useTheme', () => {
  it('should flip light to dark and store the choice', () => {
    const { result } = renderHook(() => useTheme());

    act(() => result.current.toggleTheme());

    expect(attribute()).toBe('dark');
    expect(localStorage.getItem('tt-theme')).toBe('dark');
  });

  it('should flip dark back to light and store the choice', () => {
    document.documentElement.setAttribute('data-theme', 'dark');
    const { result } = renderHook(() => useTheme());

    act(() => result.current.toggleTheme());

    expect(attribute()).toBe('light');
    expect(localStorage.getItem('tt-theme')).toBe('light');
  });

  it('should flip a second time from the new value', () => {
    const { result } = renderHook(() => useTheme());

    act(() => result.current.toggleTheme());
    act(() => result.current.toggleTheme());

    expect(attribute()).toBe('light');
  });

  it('should still flip when the browser blocks storage', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { result } = renderHook(() => useTheme());

    act(() => result.current.toggleTheme());

    expect(attribute()).toBe('dark');
  });

  it('should treat a missing attribute as light', () => {
    document.documentElement.removeAttribute('data-theme');
    const { result } = renderHook(() => useTheme());

    act(() => result.current.toggleTheme());

    expect(attribute()).toBe('dark');
  });
});
