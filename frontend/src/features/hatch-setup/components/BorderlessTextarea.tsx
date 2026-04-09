'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export interface BorderlessTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {}

export const BorderlessTextarea = React.forwardRef<HTMLTextAreaElement, BorderlessTextareaProps>(
  ({ className, rows = 4, ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        rows={rows}
        className={cn(
          'w-full resize-y border-0 border-b border-border bg-transparent px-0 py-1.5',
          'text-sm leading-relaxed text-foreground placeholder:text-muted-foreground sm:text-base',
          'rounded-none shadow-none outline-none transition-colors',
          'focus-visible:border-primary',
          'disabled:cursor-not-allowed disabled:opacity-50',
          className,
        )}
        {...props}
      />
    );
  },
);
BorderlessTextarea.displayName = 'BorderlessTextarea';
