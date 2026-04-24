'use client';

import Link from 'next/link';
import type { LabActivity, LabActivityType } from '@/lib/types/lab';
import { formatRelativeShort } from '@/components/lab/formatRelative';
import { cn } from '@/lib/utils';

const TYPE_DOT: Record<LabActivityType, string> = {
  created: 'bg-primary',
  published: 'bg-[hsl(var(--success))]',
  updated: 'bg-violet-600 dark:bg-violet-400',
  reviewed: 'bg-amber-600 dark:bg-amber-400',
  generated: 'bg-primary',
  dna_refresh: 'bg-violet-600 dark:bg-violet-400',
};

export function LabActivityFeed({ activity }: { activity: LabActivity[] }) {
  return (
    <section className="flex flex-col rounded-[13px] border border-border bg-card">
      <div className="flex flex-col gap-1 border-b border-border px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-5">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-foreground">Recent lab activity</h2>
          <p className="text-[13px] text-muted-foreground">Changes, AI generations, and publish events</p>
        </div>
        <Link href="/sessions" className="text-[13px] font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          View all →
        </Link>
      </div>
      {activity.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-muted-foreground">No activity yet — create your first module to get started</p>
      ) : (
        <ul className="divide-y divide-border">
          {activity.map((a) => (
            <li key={a.id} className="flex gap-3 px-4 py-3 sm:px-5">
              <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', TYPE_DOT[a.type])} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground">
                  <span className="text-foreground">{a.title}</span>{' '}
                  <span className="font-normal text-muted-foreground">— {a.description}</span>
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">{formatRelativeShort(a.occurredAt)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
