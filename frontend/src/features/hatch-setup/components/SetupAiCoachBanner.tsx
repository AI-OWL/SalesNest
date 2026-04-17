'use client';

import type { ReactNode } from 'react';
import { Sparkles } from 'lucide-react';
import { HATCH_AI_COACH_SURFACE_CLASS } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';

/**
 * Guidance strip — violet → brand wash so setup pages match Company DNA’s colorful AI layer.
 */
export function SetupAiCoachBanner({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'flex gap-3 px-4 py-3.5 text-sm leading-relaxed text-foreground',
        HATCH_AI_COACH_SURFACE_CLASS,
        className,
      )}
      role="status"
    >
      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-violet-600 dark:text-violet-300" aria-hidden />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">Guidance</p>
        <p className="text-[13px] leading-relaxed text-foreground/90 sm:text-sm">{children}</p>
      </div>
    </div>
  );
}
