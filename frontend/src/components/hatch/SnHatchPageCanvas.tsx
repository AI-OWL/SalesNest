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
  /** Grow with children so a parent overflow-y-auto can scroll (owner pages). */
  fillContent?: boolean;
};

/**
 * Hatch content band: full main-column width (Overview fit) with responsive gutters.
 * Avoids empty side strips on laptop / ultrawide screens.
 */
export function SnHatchPageCanvas({
  children,
  className,
  fullBleed,
  compactContent,
  fillContent,
}: SnHatchPageCanvasProps) {
  const lockFlex = !fillContent;
  return (
    <div
      className={cn(
        'relative w-full min-w-0 bg-[var(--bg)]',
        fullBleed ? 'flex flex-col pb-0' : 'flex flex-col pb-10 sm:pb-12',
        lockFlex ? 'min-h-0 flex-1' : 'h-auto min-h-full flex-none',
        className,
      )}
    >
      <div
        className={cn(
          'relative mx-auto w-full min-w-0 max-w-none font-sans text-[color:var(--t1)] not-italic',
          fullBleed ? 'flex flex-col px-0 pt-0' : '',
          lockFlex && fullBleed ? 'min-h-0 flex-1' : '',
          !fullBleed && compactContent
            ? 'flex min-w-0 flex-col px-4 pb-4 pt-4 sm:px-6 sm:pt-6'
            : '',
          lockFlex && !fullBleed && compactContent ? 'min-h-0 flex-1' : '',
          !fullBleed && !compactContent
            ? 'px-4 pt-[max(1.25rem,env(safe-area-inset-top,0px))] pb-2 sm:px-6 sm:pt-8 lg:px-8 lg:pt-10'
            : '',
        )}
      >
        {children}
      </div>
    </div>
  );
}
