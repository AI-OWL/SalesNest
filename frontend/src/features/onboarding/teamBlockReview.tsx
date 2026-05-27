'use client';

import { Pencil } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Matches company profile review rows (CompanyDnaCreateScreen `ReviewSummaryItem`). */
export function TeamBlockReviewRow({
  sectionLabel,
  questionTitle,
  valueDisplay,
  onEdit,
  valueClassName,
}: {
  sectionLabel: string;
  /** Wizard step title — shown as the question so review matches what the user answered. */
  questionTitle?: string;
  valueDisplay: string;
  onEdit: () => void;
  /** e.g. whitespace-pre-wrap for long text */
  valueClassName?: string;
}) {
  const text = valueDisplay.trim() || '—';
  const q = questionTitle?.trim();
  const editName = q ? `${sectionLabel}: ${q}` : sectionLabel;

  return (
    <div className="flex items-start gap-3 rounded-2xl bg-[color:var(--s3)] px-4 py-4 ring-1 ring-[color:rgba(255,255,255,0.07)] sm:gap-4 sm:px-5 sm:py-[1.125rem]">
      <div className="min-w-0 flex-1 space-y-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-black dark:text-[color:var(--t1)]">
          {sectionLabel}
        </p>

        {q ? (
          <>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-black dark:text-[color:var(--t1)]">
                Question
              </p>
              <p className="mt-1 text-[13px] font-medium leading-snug text-[color:var(--t2)] sm:text-[14px] sm:leading-snug">
                {q}
              </p>
            </div>
            <div className="rounded-xl bg-[color:color-mix(in_oklab,var(--s4)_55%,transparent)] px-3 py-3 ring-1 ring-[color:rgba(255,255,255,0.06)] sm:px-3.5 sm:py-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-black dark:text-[color:var(--t1)]">
                Your answer
              </p>
              <p
                className={cn(
                  'mt-1.5 text-[15px] font-medium leading-snug text-[color:var(--t1)] sm:text-[16px] sm:leading-relaxed',
                  valueClassName,
                )}
              >
                {text}
              </p>
            </div>
          </>
        ) : (
          <p
            className={cn(
              'text-[15px] font-medium leading-snug text-[color:var(--t1)] sm:text-[16px] sm:leading-relaxed',
              valueClassName,
            )}
          >
            {text}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={onEdit}
        className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[color:var(--t2)] ring-1 ring-[color:rgba(255,255,255,0.08)] transition-colors hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--onb-blue)]/40"
        aria-label={`Edit ${editName}`}
        title={`Edit ${editName}`}
      >
        <Pencil className="h-[18px] w-[18px]" aria-hidden strokeWidth={2} />
      </button>
    </div>
  );
}
