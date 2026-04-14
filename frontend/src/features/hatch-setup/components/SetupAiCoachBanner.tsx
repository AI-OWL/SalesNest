'use client';

import type { ReactNode } from 'react';
import { Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { HATCH_AI_COACH_SURFACE_CLASS } from '@/components/hatch/hatchUiTokens';

type Tone = 'sky' | 'violet';

/**
 * Consistent “AI coach” strip for Hatch setup pages (heuristic copy, not a live model).
 */
export function SetupAiCoachBanner({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
  /** @deprecated Kept on the type for callers; styling is shared inset + sparkles. */
  tone?: Tone;
}) {
  return (
    <div
      className={cn(
        'flex gap-3 px-4 py-3.5 text-sm leading-relaxed text-foreground/95',
        HATCH_AI_COACH_SURFACE_CLASS,
        className,
      )}
      role="status"
    >
      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-violet-400 dark:text-violet-300" aria-hidden />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-violet-800 dark:text-violet-200/95">
          AI coach
        </p>
        <p className="text-[13px] leading-relaxed text-foreground/90 sm:text-sm">{children}</p>
      </div>
    </div>
  );
}
