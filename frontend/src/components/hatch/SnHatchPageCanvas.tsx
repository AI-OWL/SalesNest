'use client';

import { type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type SnHatchPageCanvasProps = {
  children: ReactNode;
  className?: string;
  /** Remove horizontal padding (immersive flows). */
  fullBleed?: boolean;
  /** Tighter padding for Hatch learn (no hero bar — avoid “framed page” spacing). */
  compactContent?: boolean;
};

/**
 * Hatch content band: plain `bg-background` (no top hero gradient — consistent flat shell).
 */
export function SnHatchPageCanvas({
  children,
  className,
  fullBleed,
  compactContent,
}: SnHatchPageCanvasProps) {
  return (
    <div className={cn('relative min-h-full min-w-0 bg-background pb-12', className)}>
      <div
        className={cn(
          'relative mx-auto w-full max-w-[min(100%,92rem)] not-italic',
          fullBleed
            ? 'px-0 pt-0'
            : compactContent
              ? 'px-4 pb-4 pt-4 sm:px-6 sm:pt-6 lg:px-8'
              : 'px-6 pb-2 pt-[max(1.75rem,env(safe-area-inset-top,0px))] sm:pt-10 lg:px-8 lg:pt-12',
        )}
      >
        {children}
      </div>
    </div>
  );
}
