import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { Toast } from '.';
import { toastStore } from '@/stores';

const AUTO_DISMISS_MS = 30_000;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  toastStore.clear();
  vi.useRealTimers();
});

describe('Toast', () => {
  it('should show a toast from the store with its message', () => {
    renderWithIntl(<Toast />);

    act(() => {
      toastStore.add({
        message: 'Connected Hoa Mai TikTok',
        variant: 'success',
      });
    });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Connected Hoa Mai TikTok',
    );
  });

  it('should announce an error as an alert and paint it with the error color', () => {
    renderWithIntl(<Toast />);

    act(() => {
      toastStore.add({ message: 'Could not save', variant: 'error' });
    });

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Could not save');
    expect(alert).toHaveClass('bg-error-soft', 'text-error-text');
  });

  it('should paint an info toast with the brand primary color', () => {
    renderWithIntl(<Toast />);

    act(() => {
      toastStore.add({ message: 'Syncing', variant: 'info' });
    });

    expect(screen.getByRole('status')).toHaveClass(
      'bg-primary-soft',
      'text-primary-text',
    );
  });

  it('should remove a default toast after 30 seconds', () => {
    renderWithIntl(<Toast />);
    act(() => {
      toastStore.add({ message: 'Saved', variant: 'success' });
    });

    act(() => {
      vi.advanceTimersByTime(AUTO_DISMISS_MS - 1);
    });
    expect(screen.getByText('Saved')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
  });

  it('should keep a persistent toast past 30 seconds', () => {
    renderWithIntl(<Toast />);
    act(() => {
      toastStore.add({
        message: 'Check shop',
        variant: 'warning',
        persistent: true,
      });
    });

    act(() => {
      vi.advanceTimersByTime(AUTO_DISMISS_MS * 2);
    });

    expect(screen.getByText('Check shop')).toBeInTheDocument();
  });

  it('should keep an error toast past 30 seconds', () => {
    renderWithIntl(<Toast />);
    act(() => {
      toastStore.add({ message: 'Could not save', variant: 'error' });
    });

    act(() => {
      vi.advanceTimersByTime(AUTO_DISMISS_MS * 2);
    });

    expect(screen.getByText('Could not save')).toBeInTheDocument();
  });

  it('should close a toast when its close button is clicked', () => {
    renderWithIntl(<Toast />);
    act(() => {
      toastStore.add({ message: 'Could not save', variant: 'error' });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Close notification' }));

    expect(screen.queryByText('Could not save')).not.toBeInTheDocument();
  });

  it('should pause the timer while the pointer is over the toast and resume with the time left', () => {
    renderWithIntl(<Toast />);
    act(() => {
      toastStore.add({ message: 'Saved', variant: 'success' });
    });
    const toast = screen.getByRole('status');

    act(() => {
      vi.advanceTimersByTime(AUTO_DISMISS_MS - 10_000);
    });
    fireEvent.pointerEnter(toast);
    act(() => {
      vi.advanceTimersByTime(AUTO_DISMISS_MS);
    });
    expect(screen.getByText('Saved')).toBeInTheDocument();

    fireEvent.pointerLeave(toast);
    act(() => {
      vi.advanceTimersByTime(9_999);
    });
    expect(screen.getByText('Saved')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
  });

  it('should pause the timer while focus is inside the toast and resume when focus leaves', () => {
    renderWithIntl(<Toast />);
    act(() => {
      toastStore.add({ message: 'Saved', variant: 'success' });
    });
    const close = screen.getByRole('button', { name: 'Close notification' });

    act(() => {
      close.focus();
    });
    act(() => {
      vi.advanceTimersByTime(AUTO_DISMISS_MS * 2);
    });
    expect(screen.getByText('Saved')).toBeInTheDocument();

    act(() => {
      close.blur();
    });
    act(() => {
      vi.advanceTimersByTime(AUTO_DISMISS_MS - 1);
    });
    expect(screen.getByText('Saved')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
  });
});
