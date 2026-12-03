'use client';

import { useSyncExternalStore } from 'react';
import { toastStore } from '@/stores';

/**
 * The global toast list and the two actions on it. Any component can show a
 * toast; the `Toast` component, mounted once in the root layout, draws them.
 */
export const useToast = () => {
  const toasts = useSyncExternalStore(
    toastStore.subscribe,
    toastStore.getSnapshot,
    toastStore.getServerSnapshot,
  );

  return {
    toasts,
    showToast: toastStore.add,
    dismissToast: toastStore.remove,
  };
};
