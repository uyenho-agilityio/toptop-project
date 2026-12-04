import type { ToastEntry, ToastInput } from '@/types';

type Listener = () => void;

export type ToastStore = {
  /** The current toasts; a new list is returned after every change. */
  getSnapshot: () => ToastEntry[];
  /** Always empty: toasts exist only in the browser. */
  getServerSnapshot: () => ToastEntry[];
  /** Calls `listener` after each change; returns the unsubscribe function. */
  subscribe: (listener: Listener) => () => void;
  /** Adds a toast and returns its id. */
  add: (input: ToastInput) => string;
  /** Removes the toast with this id; does nothing if it is not there. */
  remove: (id: string) => void;
  /** Removes every toast. */
  clear: () => void;
};

const EMPTY: ToastEntry[] = [];

export const createToastStore = (): ToastStore => {
  let toasts: ToastEntry[] = EMPTY;
  let lastId = 0;
  const listeners = new Set<Listener>();

  const update = (next: ToastEntry[]) => {
    toasts = next;
    listeners.forEach(listener => listener());
  };

  return {
    getSnapshot: () => toasts,
    getServerSnapshot: () => EMPTY,
    subscribe: listener => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    add: ({ message, variant, persistent = false }) => {
      lastId += 1;
      const id = `toast-${lastId}`;
      update([
        ...toasts,
        { id, message, variant, persistent: persistent || variant === 'error' },
      ]);
      return id;
    },
    remove: id => {
      if (!toasts.some(toast => toast.id === id)) return;
      update(toasts.filter(toast => toast.id !== id));
    },
    clear: () => {
      if (toasts.length === 0) return;
      update(EMPTY);
    },
  };
};

/** The one toast list of the app, read through `useToast`. */
export const toastStore = createToastStore();
