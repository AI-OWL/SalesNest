'use client';

import Link from 'next/link';
import type { LabActivity, LabActivityType } from '@/lib/types/lab';
import { formatRelativeShort } from '@/components/lab/formatRelative';

const TYPE_COLOR: Record<LabActivityType, string> = {
  created: 'var(--signal)',
  published: 'var(--lab-grn)',
  updated: 'var(--lab-inf)',
  reviewed: 'var(--lab-piv)',
  generated: 'var(--signal)',
  dna_refresh: 'var(--lab-inf)',
};

export function LabActivityFeed({ activity }: { activity: LabActivity[] }) {
  return (
    <section
      className="flex flex-col rounded-[13px] border"
      style={{ background: 'var(--bg-1)', borderColor: 'var(--lab-bdr-1)' }}
    >
      <div className="flex flex-col gap-1 border-b border-border px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-5">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-foreground">Recent lab activity</h2>
          <p className="text-[13px] text-muted-foreground">Changes, AI generations, and publish events</p>
        </div>
        <Link
          href="/sessions"
          className="text-[13px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lab-sig)]"
          style={{ color: 'var(--lab-sig)' }}
        >
          View all →
        </Link>
      </div>
      {activity.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-muted-foreground">No activity yet — create your first module to get started</p>
      ) : (
        <ul className="divide-y divide-border">
          {activity.map((a) => (
            <li key={a.id} className="flex gap-3 px-4 py-3 sm:px-5">
              <span
                className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                style={{ background: TYPE_COLOR[a.type] }}
                aria-hidden
              />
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
