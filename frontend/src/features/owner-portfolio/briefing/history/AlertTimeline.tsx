'use client';

import { cn } from '@/lib/utils';
import type { AlertTimelinePoint } from '../api';

export function AlertTimeline({ points }: { points: AlertTimelinePoint[] }) {
  if (!points.length) {
    return <p className="text-[12.5px] text-[color:var(--t3)]">No timeline yet.</p>;
  }

  return (
    <ol className="flex flex-col gap-0">
      {points.map((p, i) => {
        const isLast = i === points.length - 1;
        const isOutcome = p.stage === 'outcome';
        return (
          <li key={`${p.stage}-${p.date}-${i}`} className="relative flex gap-3 pb-5 last:pb-0">
            <div className="flex w-3 shrink-0 flex-col items-center">
              <span
                className={cn(
                  'mt-1 shrink-0 rounded-full ring-2 ring-[color:var(--s3)]',
                  isOutcome ? 'size-3 bg-[color:var(--blue)]' : 'size-2.5 bg-[color:var(--blue)]/35',
                )}
                aria-hidden
              />
              {!isLast ? (
                <span className="mt-1 w-px flex-1 bg-[color:var(--line2)]" aria-hidden />
              ) : null}
            </div>
            <div className="min-w-0 pb-0.5">
              <p
                className={cn(
                  'text-[13px] text-[color:var(--t1)]',
                  isOutcome ? 'font-semibold' : 'font-medium',
                )}
              >
                {p.label}
              </p>
              <time className="mt-0.5 block text-[11.5px] tabular-nums text-[color:var(--t3)]" dateTime={p.date}>
                {new Date(p.date).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </time>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
