'use client';

import type { ReactNode } from 'react';
import { Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Calm guidance strip — matches form surfaces (no competing violet “AI box”).
 */
export function SetupAiCoachBanner({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'flex gap-3 rounded-xl border border-border/70 bg-muted/25 px-4 py-3.5 text-sm leading-relaxed text-foreground',
        'shadow-sm dark:border-white/[0.07] dark:bg-white/[0.03]',
        className,
      )}
      role="status"
    >
      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">Guidance</p>
        <p className="text-[13px] leading-relaxed text-foreground/90 sm:text-sm">{children}</p>
      </div>
    </div>
  );
}
