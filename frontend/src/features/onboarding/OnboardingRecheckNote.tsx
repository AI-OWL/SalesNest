'use client';

import { Info } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Compact reminder to verify AI pre-filled answers. */
export function OnboardingRecheckNote({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'flex items-start gap-2.5 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)]/60 px-3 py-2.5',
        className,
      )}
      role="note"
    >
      <Info className="mt-0.5 size-3.5 shrink-0 text-[color:var(--onb-blue)]" aria-hidden />
      <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">
        <span className="font-medium text-[color:var(--t1)]">Review pre-filled answers</span>
        {' — '}
        generated from your website and documents. Edit anything that looks wrong before you continue.
      </p>
    </div>
  );
}
