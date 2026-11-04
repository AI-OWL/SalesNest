'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BookOpen, PlayCircle } from 'lucide-react';
import { authFetch } from '@/lib/api/authFetch';
import { useAuthStore } from '@/store/authStore';
import {
  REP_CARD_SURFACE,
  RepCardFooter,
  RepCardHeader,
  RepCardLink,
} from '@/features/home/RepOverviewCardShell';
import { cn } from '@/lib/utils';
import type { WorkBoardItem, WorkBoardStatus } from '@/features/work-board/api';

const OPEN_STATUSES: WorkBoardStatus[] = ['todo', 'in_progress', 'check', 'blocked'];
const MAX_ROWS = 6;

function formatDue(due: string | null | undefined): string | null {
  if (!due) return null;
  const ms = Date.parse(due.length <= 10 ? `${due}T12:00:00` : due);
  if (!Number.isFinite(ms)) return null;
  return `Due ${new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
}

function cleanTitle(title: string): string {
  return title
    .replace(/^Complete course:\s*/i, '')
    .replace(/^Complete training scenario:\s*/i, '')
    .replace(/^["']|["']$/g, '')
    .trim();
}

function ctaLabel(item: WorkBoardItem): string {
  if (item.action_label?.trim()) {
    const label = item.action_label.trim();
    if (/open|continue|start|view/i.test(label)) {
      if (item.status === 'in_progress' || item.status === 'check') return 'Continue';
      if (item.status === 'todo') return item.kind.includes('scenario') ? 'Start' : 'Continue';
    }
    return label.replace(/\s*→\s*$/, '');
  }
  if (item.status === 'in_progress' || item.status === 'check') return 'Continue';
  return item.kind.includes('scenario') ? 'Start' : 'Continue';
}

function rowIcon(item: WorkBoardItem) {
  if (item.kind.includes('scenario')) return PlayCircle;
  return BookOpen;
}

function hrefFor(item: WorkBoardItem): string {
  if (item.action_url?.trim()) return item.action_url.trim();
  if (item.kind.includes('scenario')) return '/training';
  return '/home/programs';
}

/** Open Work Board assignments for the signed-in rep. */
export function RepAssignmentsCard({ className }: { className?: string }) {
  const userId = useAuthStore((s) => s.user?.id);

  const query = useQuery({
    queryKey: ['rep-overview', 'assignments', userId],
    queryFn: async () => {
      const res = await authFetch<{ items: WorkBoardItem[] }>('/api/work-board/items?mine=true');
      if (res.error) throw new Error(res.error);
      return res.data?.items ?? [];
    },
    enabled: Boolean(userId),
    staleTime: 60_000,
  });

  const rows = useMemo(() => {
    const items = (query.data ?? [])
      .filter((item) => OPEN_STATUSES.includes(item.status))
      .sort((a, b) => {
        const aDue = a.due_date ? Date.parse(a.due_date) : Number.POSITIVE_INFINITY;
        const bDue = b.due_date ? Date.parse(b.due_date) : Number.POSITIVE_INFINITY;
        if (aDue !== bDue) return aDue - bDue;
        return Date.parse(b.updated_at) - Date.parse(a.updated_at);
      })
      .slice(0, MAX_ROWS);
    return items;
  }, [query.data]);

  return (
    <section className={cn(REP_CARD_SURFACE, className)} aria-label="Your assignments">
      <RepCardHeader
        variant="info"
        title="Your assignments"
        info="Courses and practice assigned to you, including Work Board tasks with due dates."
      />

      {query.isPending ? (
        <div className="space-y-2 px-5 pb-5 sm:px-6" aria-busy="true">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="h-14 sn-sk rounded-xl" />
          ))}
        </div>
      ) : query.isError ? (
        <div className="px-5 pb-5 text-sn-sm text-[color:var(--t2)] sm:px-6">
          Could not load assignments. Open Work Board to see your tasks.
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-8 text-center">
          <p className="text-[15px] font-semibold text-[color:var(--t1)]">No open assignments</p>
          <p className="mt-1 max-w-sm text-sn-sm text-[color:var(--t2)]">
            When your manager assigns a course or practice scenario, it shows up here.
          </p>
        </div>
      ) : (
        <ul className="flex-1 divide-y divide-[color:var(--line2)] px-2 pb-2 sm:px-3">
          {rows.map((item) => {
            const Icon = rowIcon(item);
            const due = formatDue(item.due_date);
            const href = hrefFor(item);
            const label = ctaLabel(item);
            return (
              <li key={item.id}>
                <div className="flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-[color:var(--s3)]/50">
                  <span
                    className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s2))] text-[color:var(--blue)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_20%,var(--line2))]"
                    aria-hidden
                  >
                    <Icon className="size-[18px]" strokeWidth={2} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">
                      {cleanTitle(item.title)}
                    </p>
                    {due ? (
                      <span className="mt-1 inline-flex rounded-md bg-[color:var(--s3)] px-1.5 py-0.5 text-[11px] font-medium text-[color:var(--t2)] ring-1 ring-inset ring-[color:var(--line2)]">
                        {due}
                      </span>
                    ) : (
                      <span className="mt-1 block text-[11px] text-[color:var(--t3)]">No due date</span>
                    )}
                  </div>
                  <Link
                    href={href}
                    className="inline-flex shrink-0 items-center gap-1 text-sn-sm font-semibold text-[color:var(--blue)] transition-colors hover:text-[color:var(--blue-h)]"
                  >
                    {label}
                    <ArrowRight className="size-3.5" aria-hidden />
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <RepCardFooter>
        <span className="text-sn-xs text-[color:var(--t2)]">
          {rows.length > 0 ? (
            <>
              <span className="font-semibold tabular-nums text-[color:var(--t1)]">{rows.length}</span> open
            </>
          ) : (
            'Assignments sync from your Work Board'
          )}
        </span>
        <RepCardLink href="/work-board">Work Board</RepCardLink>
      </RepCardFooter>
    </section>
  );
}
