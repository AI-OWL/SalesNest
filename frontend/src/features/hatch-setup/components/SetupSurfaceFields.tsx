'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

/** Matches `hatchSetupFormPrimitives` + Hatch admin cards (Team Progress, dashboard). */
const surfaceBase =
  'w-full rounded-xl border border-input bg-background text-sm leading-normal text-foreground shadow-sm placeholder:text-muted-foreground ' +
  'transition-colors ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ' +
  'disabled:cursor-not-allowed disabled:opacity-50';

export interface SetupSurfaceInputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

export const SetupSurfaceInput = React.forwardRef<HTMLInputElement, SetupSurfaceInputProps>(
  ({ className, type = 'text', ...props }, ref) => (
    <input ref={ref} type={type} className={cn(surfaceBase, 'h-10 px-3.5', className)} {...props} />
  ),
);
SetupSurfaceInput.displayName = 'SetupSurfaceInput';

export interface SetupSurfaceTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {}

export const SetupSurfaceTextarea = React.forwardRef<HTMLTextAreaElement, SetupSurfaceTextareaProps>(
  ({ className, rows = 4, ...props }, ref) => (
    <textarea
      ref={ref}
      rows={rows}
      className={cn(surfaceBase, 'min-h-[120px] resize-y px-3.5 py-2.5', className)}
      {...props}
    />
  ),
);
SetupSurfaceTextarea.displayName = 'SetupSurfaceTextarea';

export interface SetupSurfaceSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {}

export const SetupSurfaceSelect = React.forwardRef<HTMLSelectElement, SetupSurfaceSelectProps>(
  ({ className, children, ...props }, ref) => (
    <select ref={ref} className={cn(surfaceBase, 'h-10 cursor-pointer px-3.5 pr-9', className)} {...props}>
      {children}
    </select>
  ),
);
SetupSurfaceSelect.displayName = 'SetupSurfaceSelect';
