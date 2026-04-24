'use client';

import { type ReactNode } from 'react';
import {
  HATCH_LEAD_STYLE_HERO_GRADIENT_CLASS,
  HATCH_PAGE_AMBIENT_LAYER_CLASS,
} from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';

export type HatchLeadLibraryPageChromeProps = {
  children: ReactNode;
  className?: string;
  /** Merges onto the inner content wrapper (padding, vertical rhythm). */
  contentClassName?: string;
};

/**
 * Vertical rhythm for Hatch pages that wrapped Lead Library–style layouts.
 * Flat canvas only — no top color wash (uses parent `bg-background` from the shell).
 */
export function HatchLeadLibraryPageChrome({
  children,
  className,
  contentClassName,
}: HatchLeadLibraryPageChromeProps) {
  return (
    <div className={cn('relative min-w-0', className)}>
      <div className={HATCH_PAGE_AMBIENT_LAYER_CLASS} aria-hidden />
      <div className={HATCH_LEAD_STYLE_HERO_GRADIENT_CLASS} aria-hidden />
      <div
        className={cn(
          'relative z-10 min-w-0 space-y-6 pb-16 sm:space-y-8 sm:pb-20 lg:pb-24',
          contentClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}
