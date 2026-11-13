'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Play, Target } from 'lucide-react';
import { authFetch } from '@/lib/api/authFetch';
import { useAuthStore } from '@/store/authStore';
import { REP_CARD_SURFACE } from '@/features/home/RepOverviewCardShell';
import { cn } from '@/lib/utils';
import type { WorkBoardItem, WorkBoardStatus } from '@/features/work-board/api';

const OPEN_STATUSES: WorkBoardStatus[] = ['todo', 'in_progress', 'check', 'blocked'];
const MAX_ROWS = 6;
const CARD_PAD = 'p-4 sm:p-5';
const TABLE_HEAD =
  'bg-[color:var(--s3)] text-[11px] font-semibold uppercase tracking-[0.04em] text-[color:var(--t3)]';
const PILL_WARN =
  'inline-flex rounded-full bg-[color:var(--at)] px-2.5 py-0.5 text-[12px] font-medium text-[color:var(--a)]';
const PILL_OK =
  'inline-flex rounded-full bg-[color:var(--gt)] px-2.5 py-0.5 text-[12px] font-medium text-[color:var(--g)]';

function formatDue(due: string | null | undefined): { label: string; overdue: boolean } | null {
  if (!due) return null;
  const ms = Date.parse(due.length <= 10 ? `${due}T12:00:00` : due);
  if (!Number.isFinite(ms)) return null;
  return {
    label: `Due ${new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`,
    overdue: ms < Date.now(),
  };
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
  if (item.kind.includes('scenario')) return Play;
  return BookOpen;
}

function hrefFor(item: WorkBoardItem): string {
  if (item.action_url?.trim()) return item.action_url.trim();
  if (item.kind.includes('scenario')) return '/training';
  return '/home/programs';
}

function kindLabel(item: WorkBoardItem): string {
  if (item.kind.includes('scenario')) return 'Practice';
  if (item.kind.includes('course') || item.kind.includes('module')) return 'Course';
  return 'Task';
}

/** Open Work Board assignments — table chrome matches admin overview lists. */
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
    return (query.data ?? [])
      .filter((item) => OPEN_STATUSES.includes(item.status))
      .sort((a, b) => {
        const aDue = a.due_date ? Date.parse(a.due_date) : Number.POSITIVE_INFINITY;
        const bDue = b.due_date ? Date.parse(b.due_date) : Number.POSITIVE_INFINITY;
        if (aDue !== bDue) return aDue - bDue;
        return Date.parse(b.updated_at) - Date.parse(a.updated_at);
      })
      .slice(0, MAX_ROWS);
  }, [query.data]);

  const overdueCount = rows.filter((item) => {
    const due = formatDue(item.due_date);
    return due?.overdue;
  }).length;

  return (
    <section className={cn(REP_CARD_SURFACE, 'overflow-hidden', className)} aria-label="Your assignments">
      <div className={cn(CARD_PAD, 'pb-2')}>
        <h3 className="text-sn-lg font-semibold text-[color:var(--t1)]">Your assignments</h3>
        <p className="mt-0.5 text-sn-sm text-[color:var(--t2)]">
          {query.isPending
            ? 'Loading open work…'
            : rows.length > 0
              ? `${rows.length} open · ${overdueCount > 0 ? `${overdueCount} overdue` : 'on track'}`
              : 'Courses and practice your manager assigns show up here.'}
        </p>
      </div>

      {query.isPending ? (
        <div className={cn('space-y-2', CARD_PAD, 'pt-0')} aria-busy>
          <div className="h-10 sn-sk rounded-md" />
          <div className="h-10 sn-sk rounded-md" />
        </div>
      ) : query.isError ? (
        <div className={cn(CARD_PAD, 'pt-0 text-sn-sm text-[color:var(--t2)]')}>
          Could not load assignments. Open Work Board to see your tasks.
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 px-5 py-8 text-center">
          <span className="flex size-10 items-center justify-center rounded-full bg-[color:var(--gt)] text-[color:var(--g)]">
            <Target className="size-5" aria-hidden />
          </span>
          <p className="text-sn-sm font-semibold text-[color:var(--t1)]">No open assignments</p>
          <p className="max-w-[32ch] text-sn-xs leading-snug text-[color:var(--t2)]">
            When your manager assigns a course or practice scenario, it shows up here.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[22rem] border-collapse text-left">
            <thead>
              <tr className={TABLE_HEAD}>
                <th className="px-4 py-2 font-semibold sm:px-5">Assignment</th>
                <th className="px-2 py-2 font-semibold">Type</th>
                <th className="px-2 py-2 font-semibold">Due</th>
                <th className="px-4 py-2 text-right font-semibold sm:px-5">Next</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((item) => {
                const Icon = rowIcon(item);
                const due = formatDue(item.due_date);
                const href = hrefFor(item);
                const label = ctaLabel(item);
                return (
                  <tr
                    key={item.id}
                    className="border-b border-[color:var(--line2)] last:border-0 transition-colors hover:bg-[color:var(--s3)]/40"
                  >
                    <td className="h-12 px-4 py-0 pr-2 sm:px-5">
                      <div className="flex h-12 items-center gap-2.5">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[color:var(--blue)]">
                          <Icon className="size-3.5" strokeWidth={2.25} aria-hidden />
                        </span>
                        <span className="truncate text-[14px] font-bold text-[color:var(--t1)]">
                          {cleanTitle(item.title)}
                        </span>
                      </div>
                    </td>
                    <td className="h-12 px-2 py-0">
                      <div className="flex h-12 items-center">
                        <span className={PILL_OK}>{kindLabel(item)}</span>
                      </div>
                    </td>
                    <td className="h-12 px-2 py-0">
                      <div className="flex h-12 items-center">
                        {due ? (
                          <span className={due.overdue ? PILL_WARN : PILL_OK}>{due.label}</span>
                        ) : (
                          <span className="text-sn-xs text-[color:var(--t3)]">—</span>
                        )}
                      </div>
                    </td>
                    <td className="h-12 px-4 py-0 text-right sm:px-5">
                      <div className="flex h-12 items-center justify-end">
                        <Link
                          href={href}
                          className="inline-flex items-center gap-0.5 text-[14px] font-medium text-[color:var(--blue)] transition-colors hover:text-[color:var(--blue-h)]"
                        >
                          {label}
                          <span aria-hidden>→</span>
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className={cn('mt-auto border-t border-[color:var(--line2)]', CARD_PAD, 'py-3')}>
        <Link
          href="/work-board"
          className="inline-flex items-center gap-1 text-[14px] font-medium text-[color:var(--blue)] hover:text-[color:var(--blue-h)]"
        >
          Open Work Board
          <span aria-hidden>→</span>
        </Link>
      </div>
    </section>
  );
}
