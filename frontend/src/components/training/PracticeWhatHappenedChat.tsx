'use client';

import { useMemo } from 'react';
import { Loader2, MessageCircle } from 'lucide-react';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { cn } from '@/lib/utils';
import { humanizeDisplayText } from '@/lib/copy/humanize';
import type { UserTurnCoachingRow } from '@/features/training/coachingMetricDetail';

type PracticeWhatHappenedChatProps = {
  items: UserTurnCoachingRow[];
  isLoading?: boolean;
  className?: string;
};

function hasCoachingContent(row: UserTurnCoachingRow): boolean {
  const wrong = row.what_was_wrong?.trim();
  const better = row.better_approach?.trim() || row.coaching?.trim();
  return Boolean(wrong || better);
}

function HatchAvatar() {
  return (
    <span
      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--blue)_16%,var(--s2))] text-sn-xs font-bold text-[color:var(--blue)]"
      aria-hidden
    >
      H
    </span>
  );
}

function CoachingMoment({
  index,
  said,
  wrong,
  better,
  isLast,
}: {
  index: number;
  said: string;
  wrong?: string;
  better?: string;
  isLast: boolean;
}) {
  return (
    <article className={cn('relative', !isLast && 'pb-10')}>
      <p className="mb-3 text-center text-sn-xs font-medium tabular-nums text-[color:var(--t3)]">
        Moment {index + 1}
      </p>

      <div className="space-y-2.5">
        <div className="flex justify-end">
          <div className="min-w-0 max-w-[min(100%,28rem)]">
            <p className="mb-1 pr-1 text-right text-sn-xs font-medium text-[color:var(--t3)]">You</p>
            <div
              className={cn(
                'rounded-[1.125rem] rounded-br-md px-4 py-2.5 text-sn-base leading-[1.55]',
                'bg-[color:var(--blue)] text-white',
                'shadow-[0_8px_24px_-12px_color-mix(in_oklab,var(--blue)_55%,transparent)]',
              )}
            >
              <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{said}</p>
            </div>
          </div>
        </div>

        {wrong ? (
          <div className="flex items-end gap-2.5 pr-6 sm:pr-10">
            <HatchAvatar />
            <div className="min-w-0 max-w-[min(100%,30rem)]">
              <p className="mb-1 text-sn-xs font-medium text-[color:var(--t3)]">Hatch</p>
              <div
                className={cn(
                  'rounded-[1.125rem] rounded-bl-md px-4 py-3',
                  'bg-[color:color-mix(in_oklab,var(--blue)_9%,var(--s1))]',
                  'shadow-[0_4px_16px_-10px_color-mix(in_oklab,var(--blue)_35%,transparent)]',
                )}
              >
                <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
                  What went wrong
                </p>
                <p className="mt-1.5 text-sn-sm leading-relaxed text-[color:var(--t1)]">{wrong}</p>
              </div>
            </div>
          </div>
        ) : null}

        {better ? (
          <div className="flex items-end gap-2.5 pr-6 sm:pr-10">
            {!wrong ? <HatchAvatar /> : <span className="size-8 shrink-0" aria-hidden />}
            <div className="min-w-0 max-w-[min(100%,30rem)]">
              {!wrong ? <p className="mb-1 text-sn-xs font-medium text-[color:var(--t3)]">Hatch</p> : null}
              <div
                className={cn(
                  'rounded-[1.125rem] rounded-bl-md px-4 py-3',
                  'bg-[color:color-mix(in_oklab,var(--pu)_11%,var(--s1))]',
                  'shadow-[0_4px_16px_-10px_color-mix(in_oklab,var(--pu)_30%,transparent)]',
                )}
              >
                <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--pu)]">
                  Say this instead
                </p>
                <p className="mt-2 text-sn-base font-medium leading-[1.55] text-[color:var(--t1)]">
                  &ldquo;{better}&rdquo;
                </p>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </article>
  );
}

export function PracticeWhatHappenedChat({
  items,
  isLoading = false,
  className,
}: PracticeWhatHappenedChatProps) {
  const mistakes = useMemo(
    () => items.filter((row) => row.user_said.trim() && hasCoachingContent(row)),
    [items],
  );

  return (
    <section
      className={cn(
        ENTERPRISE_SURFACE_STATIC,
        'overflow-hidden border-t-[3px] border-t-[color:color-mix(in_oklab,var(--blue)_50%,var(--line2))]',
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-3 px-5 py-4 sm:px-6">
        <span
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[color:var(--blue)]"
        >
          <MessageCircle className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">What happened</h2>
          <p className="mt-0.5 text-sn-xs leading-relaxed text-[color:var(--t3)]">
            Your lines, what missed, and a better way to say it
          </p>
        </div>
        {mistakes.length > 0 ? (
          <span
            className="rounded-full bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] px-2.5 py-1 text-sn-xs font-semibold tabular-nums text-[color:var(--blue)]"
          >
            {mistakes.length} moment{mistakes.length === 1 ? '' : 's'}
          </span>
        ) : null}
      </div>

      <div
        className="sn-scrollbar-none h-[min(38rem,68vh)] overflow-y-auto bg-[color:var(--s1)]"
        aria-label="Coaching moments from your call"
      >
        <div className="px-4 py-5 sm:px-6 sm:py-6">
          {isLoading ? (
            <div className="flex h-full min-h-[20rem] flex-col items-center justify-center gap-3 px-4 text-center">
              <Loader2 className="size-8 animate-spin text-[color:var(--blue)]" aria-hidden />
              <p className="text-sn-sm font-medium text-[color:var(--t1)]">Building your coaching thread…</p>
              <p className="max-w-xs text-sn-xs leading-relaxed text-[color:var(--t3)]">
                Hatch is matching your lines to fixes.
              </p>
            </div>
          ) : mistakes.length === 0 ? (
            <div className="flex h-full min-h-[20rem] flex-col items-center justify-center px-4 text-center">
              <span
                className="flex size-12 items-center justify-center rounded-2xl bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[color:var(--blue)]"
              >
                <MessageCircle className="size-6" aria-hidden />
              </span>
              <p className="mt-4 text-sn-base font-semibold text-[color:var(--t1)]">No major misses flagged</p>
              <p className="mt-2 max-w-sm text-sn-sm leading-relaxed text-[color:var(--t3)]">
                When something needs work, you&apos;ll see a short thread here: what you said, what to change, and a line to
                try on the next call.
              </p>
            </div>
          ) : (
            <div className="mx-auto flex w-full max-w-xl flex-col">
              {mistakes.map((row, index) => {
                const said = humanizeDisplayText(row.user_said);
                const wrong = humanizeDisplayText(row.what_was_wrong);
                const better = humanizeDisplayText(row.better_approach || row.coaching);

                return (
                  <CoachingMoment
                    key={`${said}-${index}`}
                    index={index}
                    said={said}
                    wrong={wrong || undefined}
                    better={better || undefined}
                    isLast={index === mistakes.length - 1}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
