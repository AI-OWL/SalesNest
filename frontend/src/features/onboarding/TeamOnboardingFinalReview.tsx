'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { onbQuizInputCls } from '@/app/onboarding/onboardingBlockTheme';
import { Textarea } from '@/components/ui/textarea';

export interface ReviewSection {
  id: string;
  title: string;
  /** Pre-formatted markdown-ish plain text */
  body: string;
}

export interface TeamOnboardingFinalReviewProps {
  sections: ReviewSection[];
  addenda: string[];
  onAddendumChange: (index: number, value: string) => void;
  onBack: () => void;
  onFinish: () => void;
  busy: boolean;
}

export function TeamOnboardingFinalReview({
  sections,
  addenda,
  onAddendumChange,
  onBack,
  onFinish,
  busy,
}: TeamOnboardingFinalReviewProps) {
  const [idx, setIdx] = useState(0);
  const maxIdx = Math.max(0, sections.length - 1);

  useEffect(() => {
    setIdx(0);
  }, [sections.length]);

  const current = sections[idx];
  const add = addenda[idx] ?? '';
  const isLast = idx >= maxIdx;

  return (
    <div className="flex min-h-0 w-full max-w-4xl flex-1 flex-col px-4 pb-6 pt-2 sm:px-6">
      <button
        type="button"
        className="mb-3 inline-flex w-fit items-center gap-1.5 text-[12px] font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]"
        onClick={onBack}
        disabled={busy}
      >
        <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden />
        Back
      </button>
      <h1 className="text-[13px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">Final review</h1>
      <p className="mt-2 text-[15px] font-semibold text-[color:var(--t1)] sm:text-[16px]">
        Step {idx + 1} of {sections.length}
      </p>
      <p className="mt-1 text-[13px] leading-relaxed text-[color:var(--t2)] sm:text-[14px]">
        Confirm each area. Add nuance below if something is missing.
      </p>

      <div className="mb-4 mt-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Review sections">
        {sections.map((s, i) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={i === idx}
            onClick={() => setIdx(i)}
            className={cn(
              'rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors',
              i === idx
                ? 'bg-[color:var(--onb-blue)] text-white'
                : 'bg-[color:var(--s3)] text-[color:var(--t2)] ring-1 ring-[color:var(--line)] hover:bg-[color:var(--s4)]',
            )}
          >
            {i + 1}. {s.title}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] p-4 sm:p-5">
        {current ? (
          <>
            <h2 className="text-[1.2rem] font-semibold text-[color:var(--t1)]">{current.title}</h2>
            <div
              className="mt-3 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-[color:var(--t1)]"
            >
              {current.body.trim() ? current.body : '— No answers yet for this section.'}
            </div>
            <label className="mt-5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
              Add or clarify (optional)
            </label>
            <Textarea
              value={add}
              onChange={(e) => onAddendumChange(idx, e.target.value)}
              rows={4}
              placeholder="Anything else reviewers or the model should know…"
              disabled={busy}
              className={cn(onbQuizInputCls(false), 'mt-2 min-h-[100px] resize-y text-[14px]')}
            />
          </>
        ) : null}
      </div>

      <div className="mt-5 flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={idx === 0 || busy}
          onClick={() => setIdx((i) => Math.max(0, i - 1))}
          className="inline-flex h-11 min-w-[96px] items-center justify-center gap-1.5 rounded-2xl bg-[color:var(--s3)] px-4 text-[14px] font-semibold text-[color:var(--t1)] ring-1 ring-[color:rgba(255,255,255,0.08)] disabled:opacity-35"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Previous
        </button>
        {!isLast ? (
          <button
            type="button"
            onClick={() => setIdx((i) => Math.min(maxIdx, i + 1))}
            disabled={busy}
            className="inline-flex h-11 min-w-[100px] items-center justify-center gap-1.5 rounded-2xl bg-[color:var(--onb-blue)] px-5 text-[14px] font-semibold text-white disabled:opacity-40"
          >
            Next
            <ArrowRight className="h-4 w-4" aria-hidden />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void onFinish()}
            disabled={busy}
            className="inline-flex h-11 min-w-[160px] items-center justify-center gap-2 rounded-2xl bg-[color:var(--color-primary)] px-5 text-[14px] font-semibold text-[color:var(--color-primary-text)] disabled:opacity-40"
          >
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                Building workspace…
              </>
            ) : (
              <>Generate Company DNA &amp; finish</>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
