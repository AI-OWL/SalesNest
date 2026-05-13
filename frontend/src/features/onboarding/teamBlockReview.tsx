'use client';

import { Pencil } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Matches company profile review rows (CompanyDnaCreateScreen `ReviewSummaryItem`). */
export function TeamBlockReviewRow({
  sectionLabel,
  valueDisplay,
  onEdit,
  valueClassName,
}: {
  sectionLabel: string;
  valueDisplay: string;
  onEdit: () => void;
  /** e.g. whitespace-pre-wrap for long text */
  valueClassName?: string;
}) {
  const text = valueDisplay.trim() || '—';

  return (
    <div className="flex items-start gap-3 rounded-2xl bg-[color:var(--s3)] px-4 py-4 ring-1 ring-[color:rgba(255,255,255,0.07)] sm:gap-4 sm:px-5 sm:py-[1.125rem]">
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
          {sectionLabel}
        </p>
        <p
          className={cn(
            'mt-2 text-[15px] font-medium leading-snug text-[color:var(--t1)] sm:text-[16px] sm:leading-relaxed',
            valueClassName,
          )}
        >
          {text}
        </p>
      </div>
      <button
        type="button"
        onClick={onEdit}
        className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[color:var(--t2)] ring-1 ring-[color:rgba(255,255,255,0.08)] transition-colors hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--onb-blue)]/40"
        aria-label={`Edit ${sectionLabel}`}
        title={`Edit ${sectionLabel}`}
      >
        <Pencil className="h-[18px] w-[18px]" aria-hidden strokeWidth={2} />
      </button>
    </div>
  );
}
