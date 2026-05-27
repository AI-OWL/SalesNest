'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, FileUp, Loader2, Pencil } from 'lucide-react';
import { cn } from '@/lib/utils';
import { onbQuizInputCls } from '@/app/onboarding/onboardingBlockTheme';
import { Textarea } from '@/components/ui/textarea';

export type FinalReviewRow = {
  id: string;
  label: string;
  value: string;
  /** Jump back to the wizard to change this field */
  onEdit?: () => void;
};

export interface ReviewSection {
  id: string;
  title: string;
  /** Structured label / answer pairs (preferred). */
  rows?: FinalReviewRow[];
  /** Fallback plain body when rows are absent */
  body?: string;
}

export interface TeamOnboardingFinalReviewProps {
  sections: ReviewSection[];
  addenda: string[];
  onAddendumChange: (index: number, value: string) => void;
  onBack: () => void;
  onFinish: (opts: { closingNotes: string; closingFile: File | null }) => void | Promise<void>;
  busy: boolean;
}

type Phase = 'tabs' | 'extras';

export function TeamOnboardingFinalReview({
  sections,
  addenda,
  onAddendumChange,
  onBack,
  onFinish,
  busy,
}: TeamOnboardingFinalReviewProps) {
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>('tabs');
  const [wantsExtras, setWantsExtras] = useState<boolean | null>(null);
  const [closingNotes, setClosingNotes] = useState('');
  const [closingFile, setClosingFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const maxIdx = Math.max(0, sections.length - 1);

  useEffect(() => {
    setIdx(0);
    setPhase('tabs');
    setWantsExtras(null);
    setClosingNotes('');
    setClosingFile(null);
  }, [sections.length]);

  const current = sections[idx];
  const add = addenda[idx] ?? '';
  const isLastTab = idx >= maxIdx;

  const onPickClosingFile = (f: File | null) => {
    if (!f) {
      setClosingFile(null);
      return;
    }
    if (!/\.(pdf|docx)$/i.test(f.name)) {
      setClosingFile(null);
      return;
    }
    setClosingFile(f);
  };

  if (phase === 'extras') {
    if (busy) {
      return (
        <div className="flex min-h-[40vh] flex-1 flex-col items-center justify-center gap-4 px-4 py-12">
          <Loader2 className="h-10 w-10 shrink-0 animate-spin text-[color:var(--onb-blue)]" aria-hidden />
          <p className="text-center text-[15px] font-medium text-black dark:text-[color:var(--t1)]">Generating your Company DNA…</p>
          <p className="max-w-sm text-center text-[13px] text-[color:var(--t2)]">
            This usually takes a few seconds. You can refine everything on the Company DNA page next.
          </p>
        </div>
      );
    }

    return (
      <div className="flex min-h-0 w-full max-w-4xl flex-1 flex-col overflow-hidden px-4 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] sm:px-6">
        <button
          type="button"
          className="mb-3 inline-flex w-fit items-center gap-1.5 text-[12px] font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]"
          onClick={() => {
            if (busy) return;
            setPhase('tabs');
            setWantsExtras(null);
          }}
          disabled={busy}
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Back to review
        </button>
        <h1 className="text-[13px] font-semibold uppercase tracking-[0.1em] text-black dark:text-[color:var(--t1)]">Almost done</h1>
        <p className="mt-2 text-[1.25rem] font-semibold leading-snug text-black dark:text-[color:var(--t1)] sm:text-[1.35rem]">
          Anything else we should know?
        </p>
        <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-[color:var(--t2)] sm:text-[14px]">
          Optional — add context or a document. We keep this compact for a fast first pass of your Company DNA. You can
          refine everything later on the Company DNA page.
        </p>

        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void onFinish({ closingNotes: '', closingFile: null });
            }}
            className="rounded-full bg-[color:var(--s3)] px-4 py-2 text-[13px] font-semibold text-[color:var(--t2)] ring-1 ring-[color:var(--line)] transition-colors hover:bg-[color:var(--s4)]"
          >
            No — generate DNA
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setWantsExtras(true)}
            className={cn(
              'rounded-full px-4 py-2 text-[13px] font-semibold transition-colors',
              wantsExtras === true
                ? 'bg-[color:var(--onb-blue)] text-white'
                : 'bg-[color:var(--s3)] text-[color:var(--t2)] ring-1 ring-[color:var(--line)] hover:bg-[color:var(--s4)]',
            )}
          >
            Yes — I have more
          </button>
        </div>

        {wantsExtras === true ? (
          <div className="mt-6 min-h-0 flex-1 space-y-4 overflow-y-auto rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] p-4 sm:p-5">
            <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-black dark:text-[color:var(--t1)]">
              Notes
            </label>
            <Textarea
              value={closingNotes}
              onChange={(e) => setClosingNotes(e.target.value)}
              rows={5}
              disabled={busy}
              maxLength={8000}
              placeholder="Policies, positioning nuance, regions, or anything that did not fit the earlier steps…"
              className={cn(onbQuizInputCls(false), 'min-h-[120px] resize-y text-[14px]')}
            />
            <div>
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="sr-only"
                onChange={(e) => onPickClosingFile(e.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl bg-[color:var(--s3)] px-4 py-2.5 text-[13px] font-semibold text-[color:var(--t1)] ring-1 ring-[color:rgba(255,255,255,0.08)] transition-colors hover:bg-[color:var(--s4)]"
              >
                <FileUp className="h-4 w-4 shrink-0" aria-hidden />
                {closingFile ? `Attached: ${closingFile.name}` : 'Attach PDF or DOCX (optional)'}
              </button>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void onFinish({ closingNotes: closingNotes.trim(), closingFile })}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[color:var(--color-primary)] px-5 text-[14px] font-semibold text-[color:var(--color-primary-text)] disabled:opacity-40 sm:w-auto"
            >
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  Generating…
                </>
              ) : (
                <>Generate Company DNA &amp; finish</>
              )}
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 w-full max-w-4xl flex-1 flex-col overflow-hidden px-4 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] sm:px-6">
      <button
        type="button"
        className="mb-3 inline-flex w-fit items-center gap-1.5 text-[12px] font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]"
        onClick={() => {
          if (idx > 0) setIdx((i) => Math.max(0, i - 1));
          else onBack();
        }}
        disabled={busy}
      >
        <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden />
        Back
      </button>
      <h1 className="text-[13px] font-semibold uppercase tracking-[0.1em] text-black dark:text-[color:var(--t1)]">Final review</h1>
      <p className="mt-2 text-[15px] font-semibold text-black dark:text-[color:var(--t1)] sm:text-[16px]">
        Step {idx + 1} of {sections.length}
      </p>
      <p className="mt-1 text-[13px] leading-relaxed text-[color:var(--t2)] sm:text-[14px]">
        Each block shows what you entered. Edit in place, or jump back with the pencil. When all six look right, continue.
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
            <h2 className="text-[1.15rem] font-semibold text-black dark:text-[color:var(--t1)] sm:text-[1.2rem]">{current.title}</h2>

            {current.rows && current.rows.length > 0 ? (
              <ul className="mt-4 space-y-3" aria-label="Review fields">
                {current.rows.map((row) => (
                  <li
                    key={row.id}
                    className="rounded-xl border border-[color:color-mix(in_oklab,var(--line)_70%,transparent)] bg-[color:color-mix(in_oklab,var(--s3)_55%,transparent)] p-3.5 sm:p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-black dark:text-[color:var(--t1)]">
                          {row.label}
                        </p>
                        <p className="mt-1.5 whitespace-pre-wrap break-words text-[14px] font-medium leading-relaxed text-[color:var(--t1)]">
                          {row.value.trim() ? row.value : '—'}
                        </p>
                      </div>
                      {row.onEdit ? (
                        <button
                          type="button"
                          onClick={row.onEdit}
                          disabled={busy}
                          className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[color:var(--t2)] ring-1 ring-[color:rgba(255,255,255,0.08)] transition-colors hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)] disabled:opacity-40"
                          aria-label={`Edit ${row.label}`}
                          title="Edit"
                        >
                          <Pencil className="h-4 w-4" aria-hidden strokeWidth={2} />
                        </button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-3 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-[color:var(--t1)]">
                {current.body?.trim() ? current.body : '— No answers yet for this section.'}
              </div>
            )}

            <label className="mt-6 block text-[11px] font-semibold uppercase tracking-[0.12em] text-black dark:text-[color:var(--t1)]">
              Add detail for this section (optional)
            </label>
            <Textarea
              value={add}
              onChange={(e) => onAddendumChange(idx, e.target.value)}
              rows={3}
              placeholder="Anything else reviewers should know for this block…"
              disabled={busy}
              className={cn(onbQuizInputCls(false), 'mt-2 min-h-[88px] resize-y text-[14px]')}
            />
          </>
        ) : null}
      </div>

      <div className="mt-5 flex shrink-0 items-center justify-between gap-3">
        <button
          type="button"
          disabled={idx === 0 || busy}
          onClick={() => setIdx((i) => Math.max(0, i - 1))}
          className="inline-flex h-11 min-w-[96px] items-center justify-center gap-1.5 rounded-2xl bg-[color:var(--s3)] px-4 text-[14px] font-semibold text-[color:var(--t1)] ring-1 ring-[color:rgba(255,255,255,0.08)] disabled:opacity-35"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Previous
        </button>
        {!isLastTab ? (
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
            onClick={() => {
              if (busy) return;
              setPhase('extras');
            }}
            disabled={busy}
            className="inline-flex h-11 min-w-[140px] items-center justify-center gap-1.5 rounded-2xl bg-[color:var(--onb-blue)] px-5 text-[14px] font-semibold text-white disabled:opacity-40"
          >
            Continue
            <ArrowRight className="h-4 w-4" aria-hidden />
          </button>
        )}
      </div>
    </div>
  );
}
