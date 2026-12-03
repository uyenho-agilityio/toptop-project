import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { toastStore } from '@/stores';
import { useToast } from '../useToast';

afterEach(() => {
  toastStore.clear();
});

describe('useToast', () => {
  it('should list a toast it shows', () => {
    const { result } = renderHook(() => useToast());

    act(() => {
      result.current.showToast({ message: 'Connected', variant: 'success' });
    });

    expect(result.current.toasts).toEqual([
      expect.objectContaining({ message: 'Connected', variant: 'success' }),
    ]);
  });

  it('should show an error toast as persistent', () => {
    const { result } = renderHook(() => useToast());

    act(() => {
      result.current.showToast({ message: 'Could not save', variant: 'error' });
    });

    expect(result.current.toasts[0]).toMatchObject({ persistent: true });
  });

  it('should remove a toast it dismisses', () => {
    const { result } = renderHook(() => useToast());
    let id = '';

    act(() => {
      id = result.current.showToast({ message: 'Saved', variant: 'success' });
    });
    act(() => {
      result.current.dismissToast(id);
    });

    expect(result.current.toasts).toEqual([]);
  });

  it('should see a toast shown from anywhere else in the app', () => {
    const { result } = renderHook(() => useToast());

    act(() => {
      toastStore.add({ message: 'Saved', variant: 'success' });
    });

    expect(result.current.toasts).toHaveLength(1);
  });
});
