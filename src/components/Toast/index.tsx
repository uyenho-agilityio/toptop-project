'use client';

import { useTranslations } from 'next-intl';
import { useToast } from '@/hooks';
import { ToastItem } from './ToastItem';

export const Toast = () => {
  const t = useTranslations('Toast');
  const { toasts, dismissToast } = useToast();

  return (
    <>
      {toasts.length > 0 && (
        <section
          aria-label={t('region')}
          className="pointer-events-none fixed inset-x-md top-md z-50 flex flex-col gap-sm sm:left-auto sm:w-full sm:max-w-sm"
        >
          {toasts.map(toast => (
            <ToastItem
              key={toast.id}
              toast={toast}
              closeLabel={t('close')}
              onClose={dismissToast}
            />
          ))}
        </section>
      )}
    </>
  );
};
