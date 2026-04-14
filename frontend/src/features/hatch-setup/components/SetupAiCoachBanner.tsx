'use client';

import type { ReactNode } from 'react';
import { Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

type Tone = 'sky' | 'violet';

const SKIN: Record<Tone, string> = {
  sky: 'border-sky-500/25 bg-sky-500/[0.06] dark:border-sky-500/20 dark:bg-sky-950/30',
  violet: 'border-violet-500/25 bg-violet-500/[0.06] dark:border-violet-500/20 dark:bg-violet-950/25',
};

/**
 * Consistent “AI coach” strip for Hatch setup pages (heuristic copy, not a live model).
 */
export function SetupAiCoachBanner({
  children,
  className,
  tone = 'sky',
}: {
  children: ReactNode;
  className?: string;
  tone?: Tone;
}) {
  return (
    <div
      className={cn(
        'flex gap-3 rounded-xl border px-4 py-3 text-sm leading-relaxed text-foreground/95',
        SKIN[tone],
        className,
      )}
      role="status"
    >
      <Sparkles
        className={cn(
          'mt-0.5 h-4 w-4 shrink-0',
          tone === 'sky' ? 'text-sky-600 dark:text-sky-400' : 'text-violet-600 dark:text-violet-400',
        )}
        aria-hidden
      />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">AI coach</p>
        <p>{children}</p>
      </div>
    </div>
  );
}
