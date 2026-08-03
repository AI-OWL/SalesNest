'use client';

import { User } from 'lucide-react';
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
      
    </div>
  );
}
