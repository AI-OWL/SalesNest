'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export interface BorderlessSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {}

export const BorderlessSelect = React.forwardRef<HTMLSelectElement, BorderlessSelectProps>(
  ({ className, children, ...props }, ref) => {
    return (
      <select
        ref={ref}
        className={cn(
          'w-full cursor-pointer border-0 border-b border-border bg-transparent py-1.5 pr-8',
          'text-sm text-foreground sm:text-base',
          'rounded-none shadow-none outline-none transition-colors',
          'focus-visible:border-primary',
          'disabled:cursor-not-allowed disabled:opacity-50',
          className,
        )}
        {...props}
      >
        {children}
      </select>
    );
  },
);
BorderlessSelect.displayName = 'BorderlessSelect';
