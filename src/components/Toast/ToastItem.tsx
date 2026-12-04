import { CircleCheck, CircleX, Info, TriangleAlert, X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type ReactNode,
} from 'react';
import { Alert, IconButton } from '@/components/commons';
import { TIME_DISMISS } from '@/constants';
import type { ToastEntry, ToastVariant, Variant } from '@/types';

const alertVariant: Record<ToastVariant, Variant> = {
  success: 'success',
  warning: 'warning',
  error: 'error',
  info: 'info',
};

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

export const ToastItem = ({ toast, closeLabel, onClose }: ToastItemProps) => {
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const remainingMs = useRef(TIME_DISMISS);
  const isPaused = isHovered || isFocused;

  const startHover = useCallback(() => setIsHovered(true), []);
  const endHover = useCallback(() => setIsHovered(false), []);
  const startFocus = useCallback(() => setIsFocused(true), []);
  const endFocus = useCallback((event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsFocused(false);
    }
  }, []);
  const closeToast = useCallback(() => onClose(toast.id), [onClose, toast.id]);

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
      onPointerEnter={startHover}
      onPointerLeave={endHover}
      onFocus={startFocus}
      onBlur={endFocus}
    >
      <div className="flex items-center gap-sm">
        <p className="min-w-0 flex-1 break-words">{toast.message}</p>
        <IconButton
          label={closeLabel}
          icon={<X />}
          variant={alertVariant[toast.variant]}
          fill="ghost"
          size="xs"
          onClick={closeToast}
        />
      </div>
    </Alert>
  );
};
