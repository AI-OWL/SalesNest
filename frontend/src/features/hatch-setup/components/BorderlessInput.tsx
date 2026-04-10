'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export interface BorderlessInputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

export const BorderlessInput = React.forwardRef<HTMLInputElement, BorderlessInputProps>(
  ({ className, type = 'text', ...props }, ref) => {
    return (
      <input
        type={type}
        ref={ref}
        className={cn(
          'w-full border-0 border-b border-border bg-transparent px-0 py-1.5',
          'text-sm leading-snug text-foreground placeholder:text-muted-foreground sm:text-base',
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
BorderlessInput.displayName = 'BorderlessInput';
