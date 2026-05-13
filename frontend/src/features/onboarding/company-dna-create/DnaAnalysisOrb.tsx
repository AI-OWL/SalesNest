'use client';

import { Sparkles, User } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Decorative “analysis” orb: circular user motif + subtle ring spin and breathing glow (CSS in components.css).
 */
export function DnaAnalysisOrb({ className }: { className?: string }) {
  return (
    <div className={cn('relative flex h-[72px] w-[72px] shrink-0 items-center justify-center', className)}>
      <div
        className="c-dna-orb__ring pointer-events-none absolute inset-0 rounded-full border-2 border-transparent border-t-[color:var(--color-primary)] border-r-[color:var(--color-primary-border)] opacity-80"
        aria-hidden
      />
      <div
        className="c-dna-orb__core pointer-events-none absolute inset-[10px] flex items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--color-primary)]"
        aria-hidden
      >
        <User className="h-7 w-7 opacity-90" strokeWidth={1.25} />
      </div>
      <span className="pointer-events-none absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full border border-[color:var(--line)] bg-[color:var(--s1)] text-[color:var(--color-primary)] shadow-sm">
        <Sparkles className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
      </span>
    </div>
  );
}
