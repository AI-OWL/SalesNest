'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

/** Dense, readable controls , avoids oversized “hero” inputs on long setup forms. */
const surfaceBase =
  'w-full rounded-lg border border-input bg-background text-[13px] leading-snug text-foreground shadow-sm placeholder:text-muted-foreground ' +
  'transition-colors ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ' +
  'disabled:cursor-not-allowed disabled:opacity-50';

export interface SetupSurfaceInputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

export const SetupSurfaceInput = React.forwardRef<HTMLInputElement, SetupSurfaceInputProps>(
  ({ className, type = 'text', ...props }, ref) => (
    <input ref={ref} type={type} className={cn(surfaceBase, 'h-9 px-3', className)} {...props} />
  ),
);
SetupSurfaceInput.displayName = 'SetupSurfaceInput';

export interface SetupSurfaceTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {}

export const SetupSurfaceTextarea = React.forwardRef<HTMLTextAreaElement, SetupSurfaceTextareaProps>(
  ({ className, rows = 4, ...props }, ref) => (
    <textarea
      ref={ref}
      rows={rows}
      className={cn(surfaceBase, 'min-h-[88px] resize-y px-3 py-2 text-[13px] leading-relaxed', className)}
      {...props}
    />
  ),
);
SetupSurfaceTextarea.displayName = 'SetupSurfaceTextarea';

export interface SetupSurfaceSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {}

export const SetupSurfaceSelect = React.forwardRef<HTMLSelectElement, SetupSurfaceSelectProps>(
  ({ className, children, ...props }, ref) => (
    <select ref={ref} className={cn(surfaceBase, 'h-9 cursor-pointer px-3 pr-9', className)} {...props}>
      {children}
    </select>
  ),
);
SetupSurfaceSelect.displayName = 'SetupSurfaceSelect';
