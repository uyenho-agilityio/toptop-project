'use client';

import * as React from 'react';
import { XIcon } from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { cn } from '@/utils';

// shadcn/ui Dialog, trimmed to what the app uses, styled like Sheet. Colors are
// theme tokens; the close button label is passed in, so it follows the language.

const Dialog = (props: React.ComponentProps<typeof DialogPrimitive.Root>) => (
  <DialogPrimitive.Root data-slot="dialog" {...props} />
);

type DialogContentProps = React.ComponentProps<
  typeof DialogPrimitive.Content
> & {
  closeLabel: string;
  /** Disables the close button, for a dialog that must stay open until its work ends. */
  isCloseDisabled?: boolean;
};

const DialogContent = ({
  className,
  children,
  closeLabel,
  isCloseDisabled = false,
  ...props
}: DialogContentProps) => (
  <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-foreground/40" />
    <DialogPrimitive.Content
      data-slot="dialog-content"
      className={cn(
        'bg-surface text-foreground border-border shadow-sm fixed inset-x-md top-1/2 z-50 mx-auto flex max-w-md -translate-y-1/2 flex-col gap-xl rounded-xl border p-xl',
        className,
      )}
      {...props}
    >
      {children}
      <DialogPrimitive.Close
        disabled={isCloseDisabled}
        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute top-4 right-4 rounded-md p-1 focus-visible:ring-2 focus-visible:outline-none"
      >
        <XIcon className="size-4" aria-hidden />
        <span className="sr-only">{closeLabel}</span>
      </DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
);

const DialogTitle = ({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) => (
  <DialogPrimitive.Title
    data-slot="dialog-title"
    className={cn('font-semibold text-foreground', className)}
    {...props}
  />
);

const DialogDescription = ({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) => (
  <DialogPrimitive.Description
    data-slot="dialog-description"
    className={cn('text-sm text-muted-foreground', className)}
    {...props}
  />
);

export { Dialog, DialogContent, DialogDescription, DialogTitle };
