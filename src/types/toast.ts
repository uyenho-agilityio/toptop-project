/** The meaning of a toast; it sets the color of the message. */
export type ToastVariant = 'success' | 'warning' | 'error' | 'info';

/** What the caller passes to show a toast. */
export type ToastInput = {
  /** The text, already translated by the caller. */
  message: string;
  variant: ToastVariant;
  /** Stays until closed. An `error` toast is always persistent. */
  persistent?: boolean;
};

/** A toast in the store. */
export type ToastEntry = {
  id: string;
  message: string;
  variant: ToastVariant;
  persistent: boolean;
};
