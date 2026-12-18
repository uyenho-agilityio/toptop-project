import type { ComponentProps } from 'react';
import { cn } from '@/utils';

// A native table with the theme's text and borders. Rows and cells are generic
// building blocks, so a feature composes them instead of writing raw HTML table tags.

export const Table = ({ className, ...props }: ComponentProps<'table'>) => (
  <table className={cn('w-full text-sm', className)} {...props} />
);

export const TableHead = ({ className, ...props }: ComponentProps<'thead'>) => (
  <thead
    className={cn(
      'bg-background text-muted-foreground text-left text-xs',
      className,
    )}
    {...props}
  />
);

export const TableBody = (props: ComponentProps<'tbody'>) => (
  <tbody {...props} />
);

export const TableRow = ({ className, ...props }: ComponentProps<'tr'>) => (
  <tr
    className={cn('border-border border-b last:border-b-0', className)}
    {...props}
  />
);

export const TableHeaderCell = ({
  className,
  ...props
}: ComponentProps<'th'>) => (
  <th
    scope="col"
    className={cn('px-md py-md font-medium', className)}
    {...props}
  />
);

export const TableCell = ({ className, ...props }: ComponentProps<'td'>) => (
  <td className={cn('px-md py-md', className)} {...props} />
);
