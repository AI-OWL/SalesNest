'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Play } from 'lucide-react';
import { authFetch } from '@/lib/api/authFetch';
import { useAuthStore } from '@/store/authStore';
import { REP_CARD_SURFACE, RepCardHeader } from '@/features/home/RepOverviewCardShell';
import { cn } from '@/lib/utils';
import {
  REP_OVERVIEW_ASSIGNMENT_DUE,
  REP_OVERVIEW_ASSIGNMENT_TITLE,
  REP_OVERVIEW_BODY_PRIMARY,
  REP_OVERVIEW_LINK,
} from '@/features/home/repHomePageChrome';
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
  if (item.kind.includes('scenario')) return Play;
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
      <RepCardHeader variant="minimal" dense title="Your assignments" />

      {query.isPending ? (
        <div className="space-y-0 px-5 pb-4 sm:px-6" aria-busy="true">
          {Array.from({ length: 2 }).map((_, i) => (
            <div
              key={i}
              className={cn('h-[3.25rem] sn-sk', i > 0 && 'border-t border-[color:var(--line2)]')}
            />
          ))}
        </div>
      ) : query.isError ? (
        <div className="px-5 pb-4 text-sn-sm text-[color:var(--t2)] sm:px-6">
          Could not load assignments. Open Work Board to see your tasks.
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-8 text-center">
          <p className={REP_OVERVIEW_ASSIGNMENT_TITLE}>No open assignments</p>
          <p className={cn('mt-1 max-w-sm', REP_OVERVIEW_BODY_PRIMARY, 'text-[color:var(--t2)]')}>
            When your manager assigns a course or practice scenario, it shows up here.
          </p>
        </div>
      ) : (
        <ul className="border-t border-[color:var(--line2)] pb-1">
          {rows.map((item) => {
            const Icon = rowIcon(item);
            const due = formatDue(item.due_date);
            const href = hrefFor(item);
            const label = ctaLabel(item);
            return (
              <li key={item.id} className="border-b border-[color:var(--line2)] last:border-b-0">
                <div className="flex items-center gap-3 px-5 py-3 sm:px-6 sm:py-3.5">
                  <span
                    className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[color:var(--blue)]"
                    aria-hidden
                  >
                    <Icon className="size-[17px]" strokeWidth={2} />
                  </span>
                  <p className={cn('min-w-0 flex-1 truncate', REP_OVERVIEW_ASSIGNMENT_TITLE)}>
                    {cleanTitle(item.title)}
                  </p>
                  <div className="flex shrink-0 items-center gap-4 sm:gap-5">
                    {due ? (
                      <span
                        className={cn(
                          'inline-flex rounded-full bg-[color:var(--s4)] px-2.5 py-1 ring-1 ring-inset ring-[color:var(--line2)]',
                          REP_OVERVIEW_ASSIGNMENT_DUE,
                        )}
                      >
                        {due}
                      </span>
                    ) : null}
                    <Link
                      href={href}
                      className={cn('inline-flex shrink-0 items-center gap-0.5', REP_OVERVIEW_LINK)}
                    >
                      {label}
                      <span aria-hidden>→</span>
                    </Link>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
