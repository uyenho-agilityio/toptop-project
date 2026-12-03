'use client';

import { CircleCheck, CircleX, Info, TriangleAlert, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, IconButton } from '@/components/commons';
import { TOAST_AUTO_DISMISS_MS } from '@/constants';
import { useToast } from '@/hooks';
import type { ToastEntry, ToastVariant, Variant } from '@/types';

// The brand color stands in for info: the palette has no separate info color.
const alertVariant: Record<ToastVariant, Variant> = {
  success: 'success',
  warning: 'warning',
  error: 'error',
  info: 'primary',
};

// Errors and warnings interrupt a screen reader; the rest are quiet status.
const alertRole = {
  success: 'status',
  warning: 'alert',
  error: 'alert',
  info: 'status',
} as const satisfies Record<ToastVariant, 'alert' | 'status'>;

const icons: Record<ToastVariant, ReactNode> = {
  success: <CircleCheck />,
  warning: <TriangleAlert />,
  error: <CircleX />,
  info: <Info />,
};

type ToastItemProps = {
  toast: ToastEntry;
  closeLabel: string;
  onClose: (id: string) => void;
};

// One message. A default toast closes itself after 30 seconds; the timer stops
// while the pointer is over it or focus is inside it, and resumes with the time
// that was left. A persistent toast (and every error) has no timer.
const ToastItem = ({ toast, closeLabel, onClose }: ToastItemProps) => {
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const remainingMs = useRef(TOAST_AUTO_DISMISS_MS);
  const isPaused = isHovered || isFocused;

  useEffect(() => {
    if (toast.persistent || isPaused) return;

    const startedAt = Date.now();
    const timer = setTimeout(() => onClose(toast.id), remainingMs.current);

    return () => {
      clearTimeout(timer);
      remainingMs.current -= Date.now() - startedAt;
    };
  }, [toast.id, toast.persistent, isPaused, onClose]);

  return (
    <Alert
      variant={alertVariant[toast.variant]}
      role={alertRole[toast.variant]}
      icon={icons[toast.variant]}
      className="pointer-events-auto items-center shadow-md"
      onPointerEnter={() => setIsHovered(true)}
      onPointerLeave={() => setIsHovered(false)}
      onFocus={() => setIsFocused(true)}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsFocused(false);
        }
      }}
    >
      <div className="flex items-center gap-sm">
        <p className="min-w-0 flex-1 break-words">{toast.message}</p>
        <IconButton
          label={closeLabel}
          icon={<X />}
          variant={alertVariant[toast.variant]}
          fill="ghost"
          size="xs"
          onClick={() => onClose(toast.id)}
        />
      </div>
    </Alert>
  );
};

// The toast stack, fixed to the bottom-right corner (full width on phones).
// Mounted once in the root layout, so a toast shows on every page.
export const Toast = () => {
  const t = useTranslations('Toast');
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <section
      aria-label={t('region')}
      className="pointer-events-none fixed inset-x-md bottom-md z-50 flex flex-col gap-sm sm:left-auto sm:w-full sm:max-w-sm"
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
  );
};
