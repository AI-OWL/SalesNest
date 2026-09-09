'use client';

import { cn } from '@/lib/utils';
import type { AlertTimelinePoint } from '../api';

export function AlertTimeline({ points }: { points: AlertTimelinePoint[] }) {
  if (!points.length) {
    return <p className="text-[12px] text-[color:var(--t3)]">No timeline yet.</p>;
  }

  return (
    <ol className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-0">
      {points.map((p, i) => (
        <li key={`${p.stage}-${p.date}-${i}`} className="relative flex flex-1 items-start gap-3 sm:flex-col sm:items-center sm:px-2">
          {i < points.length - 1 ? (
            <span
              className="absolute left-[7px] top-4 hidden h-[2px] w-[calc(100%-8px)] translate-x-1/2 bg-[color:var(--line2)] sm:block"
              aria-hidden
              style={{ left: '50%' }}
            />
          ) : null}
          <span
            className={cn(
              'relative z-[1] mt-0.5 size-3.5 shrink-0 rounded-full border-2 border-[color:var(--blue)] bg-[color:var(--s1)]',
              p.stage === 'outcome' && 'bg-[color:var(--blue)]',
            )}
            aria-hidden
          />
          <div className="min-w-0 sm:mt-2 sm:text-center">
            <p className="text-[12px] font-semibold text-[color:var(--t1)]">{p.label}</p>
            <time className="text-[11px] text-[color:var(--t3)]" dateTime={p.date}>
              {new Date(p.date).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </time>
          </div>
        </li>
      ))}
    </ol>
  );
}
