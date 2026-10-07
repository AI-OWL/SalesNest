'use client';

import { useState } from 'react';
import { Maximize2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { onbQuizInputCls } from '@/app/onboarding/onboardingBlockTheme';
import { fieldGapStatus, type DnaReviewFieldDef } from '@/features/onboarding/teamDnaReviewFields';
import type { RagFreshness } from '@/features/onboarding/rag/onboardingRagApi';
import { FRESHNESS_LABEL } from '@/features/onboarding/reviewFieldFreshness';

const FRESHNESS_TONE: Record<RagFreshness, string> = {
  fresh: 'text-emerald-600 dark:text-emerald-400',
  unknown_age: 'text-[color:var(--t2)]',
  likely_stale: 'text-amber-600 dark:text-amber-400',
  manually_flagged: 'text-amber-600 dark:text-amber-400',
};

type Props = {
  def: DnaReviewFieldDef;
  value: string;
  status: ReturnType<typeof fieldGapStatus>;
  flaggedMissing: boolean;
  onChange: (next: string) => void;
  /** Freshness of the extracted value; ignored once the admin edits the field. */
  freshness?: RagFreshness | null;
};

export function ReviewQuestionRow({ def, value, status, flaggedMissing, onChange, freshness }: Props) {
  const [expandOpen, setExpandOpen] = useState(false);
  const isMultiline = Boolean(def.multiline);
  const needsAttention = status === 'needs_attention' || (flaggedMissing && !value.trim());
  const showMissingTag = flaggedMissing && !value.trim();
  const showExpand = isMultiline || value.trim().length > 80;

  const inputCls = cn(
    onbQuizInputCls(needsAttention),
    isMultiline ? 'min-h-[5.5rem] max-h-[12rem] resize-y py-3 text-sn-base leading-relaxed' : 'h-11 py-2 text-sn-base',
    needsAttention &&
      'ring-[hsl(var(--destructive)/0.35)] bg-[hsl(var(--destructive)/0.06)] focus-visible:ring-[hsl(var(--destructive)/0.25)]',
  );

  const fieldBody = (
    <textarea
      id={`dna-review-${def.id}`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={def.placeholder}
      rows={isMultiline ? 4 : undefined}
      className={inputCls}
    />
  );

  const singleLineBody = (
    <input
      id={`dna-review-${def.id}`}
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={def.placeholder}
      className={inputCls}
    />
  );

  return (
    <>
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-3">
          <label
            htmlFor={`dna-review-${def.id}`}
            className="block min-w-0 flex-1 text-sn-base font-medium leading-snug text-[color:var(--t1)]"
          >
            {def.question}
          </label>
          {showExpand ? (
            <button
              type="button"
              onClick={() => setExpandOpen(true)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[color:var(--s3)] px-2 py-1 text-sn-xs font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)]"
              aria-label={`Expand ${def.label}`}
            >
              <Maximize2 className="h-3 w-3" aria-hidden />
              Enlarge
            </button>
          ) : null}
        </div>

        {isMultiline ? fieldBody : singleLineBody}

        {showMissingTag ? (
          <p className="text-sn-xs font-medium text-[hsl(var(--destructive))]">
            We couldn&apos;t find this in your uploads. Add a quick answer here.
          </p>
        ) : status === 'updated' ? (
          <p className="text-sn-xs font-medium text-[color:var(--onb-blue)]">Edited</p>
        ) : freshness && value.trim() ? (
          <p className={cn('text-sn-xs font-medium', FRESHNESS_TONE[freshness])}>
            {FRESHNESS_LABEL[freshness]}
          </p>
        ) : null}
      </div>

      <Dialog open={expandOpen} onOpenChange={setExpandOpen}>
        <DialogContent
          showCloseButton
          overlayClassName="bg-black/55 backdrop-blur-sm"
          className={cn(
            '!flex max-h-[min(88vh,760px)] w-[calc(100%-1.5rem)] max-w-2xl flex-col gap-0 overflow-hidden',
            'rounded-2xl border-0 bg-[color:var(--s1)] p-0 shadow-[0_28px_80px_-28px_rgba(0,0,0,0.72)]',
            'ring-1 ring-[color:var(--line)] sm:max-w-2xl',
          )}
        >
          <DialogHeader className="shrink-0 border-b border-[color:var(--line)] px-5 py-4 sm:px-6">
            <DialogTitle className="pr-8 text-sn-base font-semibold text-[color:var(--t1)]">
              {def.label}
            </DialogTitle>
            <DialogDescription className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
              {def.question}
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
            <textarea
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder={def.placeholder}
              className={cn(
                onbQuizInputCls(needsAttention),
                'min-h-[min(52vh,420px)] w-full resize-y text-sn-base leading-relaxed',
                needsAttention &&
                  'ring-[hsl(var(--destructive)/0.35)] bg-[hsl(var(--destructive)/0.06)]',
              )}
              aria-label={def.question}
            />
            <p className="mt-3 text-sn-xs text-[color:var(--t3)]">
              {value.length.toLocaleString()} characters · edits save when you continue
            </p>
          </div>

          <div className="flex shrink-0 justify-end gap-2 border-t border-[color:var(--line)] bg-[color:var(--s2)]/50 px-5 py-3.5 sm:px-6">
            <Button
              type="button"
              variant="ghost"
              size="lg"
              className="h-10 rounded-xl border-0 bg-[color:var(--s3)] px-5 text-sn-base font-semibold text-[color:var(--t2)] shadow-none hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)]"
              onClick={() => setExpandOpen(false)}
            >
              Done
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
