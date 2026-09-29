'use client';

import { CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DNA_REVIEW_COMPLETENESS_THRESHOLD } from '@/features/onboarding/teamDnaReviewFields';

type Props = {
  dnaPct: number;
  className?: string;
};

/** Slim DNA progress strip — no gap lists (used on review step). */
export function OnboardingDnaCompactBar({ dnaPct, className }: Props) {
  const pct = Math.min(100, Math.max(0, Math.round(dnaPct)));
  const ready = pct >= DNA_REVIEW_COMPLETENESS_THRESHOLD;

  return (
    <div
      className={cn(
        'flex flex-col gap-3 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5',
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        {ready ? (
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" aria-hidden />
        ) : (
          <span
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-[color:var(--onb-blue)] text-sn-xs font-bold text-[color:var(--onb-blue)]"
            aria-hidden
          >
            %
          </span>
        )}
        <div className="min-w-0">
          <p className="text-sn-sm font-medium text-[color:var(--t1)]">
            Company Information · {pct}% complete
          </p>
          <p className="text-sn-xs text-[color:var(--t2)]">
            {ready
              ? `Ready for review (${DNA_REVIEW_COMPLETENESS_THRESHOLD}%+ target met)`
              : `Target ${DNA_REVIEW_COMPLETENESS_THRESHOLD}% to continue`}
          </p>
        </div>
      </div>
      <div className="flex min-w-[140px] shrink-0 flex-col gap-1 sm:max-w-[200px] sm:flex-1">
        <div className="relative h-2 overflow-hidden rounded-full bg-[color:var(--s3)]">
          <div
            className={cn(
              'h-full rounded-full transition-all duration-500',
              ready ? 'bg-emerald-500' : 'bg-[color:var(--onb-blue)]',
            )}
            style={{ width: `${Math.max(pct > 0 ? 4 : 0, pct)}%` }}
          />
          <div
            className="absolute top-0 bottom-0 w-px bg-amber-500/70"
            style={{ left: `${DNA_REVIEW_COMPLETENESS_THRESHOLD}%` }}
            aria-hidden
          />
        </div>
        <div className="flex justify-between text-sn-xs tabular-nums text-[color:var(--t3)]">
          <span>0%</span>
          <span>{DNA_REVIEW_COMPLETENESS_THRESHOLD}%</span>
          <span>100%</span>
        </div>
      </div>
    </div>
  );
}
