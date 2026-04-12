'use client';

import { type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type SnHatchPageCanvasProps = {
  children: ReactNode;
  className?: string;
  /** Skip top radial mesh (e.g. full-bleed module editor children). */
  hideGradient?: boolean;
  /** Remove horizontal padding (immersive flows). */
  fullBleed?: boolean;
  /** Tighter padding for Hatch learn (no hero bar — avoid “framed page” spacing). */
  compactContent?: boolean;
};

/**
 * Same canvas rhythm as Train on leads & Practice hub: soft hero gradient + wide content band.
 */
export function SnHatchPageCanvas({
  children,
  className,
  hideGradient,
  fullBleed,
  compactContent,
}: SnHatchPageCanvasProps) {
  return (
    <div className={cn('relative min-h-full min-w-0 bg-background pb-12', className)}>
      {!hideGradient && (
        <>
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[min(420px,55vh)] bg-gradient-to-b from-primary/15 via-fuchsia-500/8 to-transparent dark:from-violet-500/12 dark:via-[rgba(229,57,53,0.06)] dark:to-transparent"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[380px] opacity-40 dark:opacity-100"
            style={{
              background:
                'radial-gradient(ellipse 80% 60% at 50% -10%, rgba(139,92,246,0.14), transparent 55%), radial-gradient(ellipse 50% 40% at 100% 0%, rgba(229,57,53,0.08), transparent 50%)',
            }}
            aria-hidden
          />
        </>
      )}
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
