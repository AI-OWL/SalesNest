'use client';

import type { ReactNode } from 'react';
import { Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

type Tone = 'sky' | 'violet';

const SKIN: Record<Tone, string> = {
  sky: 'border-[var(--sn-red-border)] bg-[var(--sn-red-soft)]',
  violet: 'border-[var(--sn-red-border)] bg-[var(--sn-red-soft)]',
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
          'text-[var(--sn-red)]',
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
