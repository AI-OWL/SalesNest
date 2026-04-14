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
 * Hatch content band: aligned with Sessions / home — max width + comfortable horizontal rhythm
 * (avoids a wide empty gutter beside the Hatch sidebar).
 */
export function SnHatchPageCanvas({
  children,
  className,
  fullBleed,
  compactContent,
}: SnHatchPageCanvasProps) {
  return (
    <div
      className={cn(
        'relative min-h-full min-w-0 pb-10 sm:pb-12',
        'bg-background',
        className,
      )}
    >
      <div
        className={cn(
          'relative mx-auto w-full max-w-[1380px] font-sans text-foreground not-italic',
          fullBleed
            ? 'px-0 pt-0'
            : compactContent
              ? 'px-4 pb-4 pt-4 sm:px-6 sm:pt-6'
              : 'px-4 pt-[max(1.25rem,env(safe-area-inset-top,0px))] pb-2 sm:px-6 sm:pt-8 lg:px-8 lg:pt-10',
        )}
      >
        {children}
      </div>
    </div>
  );
}
