'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Plus,
  TriangleAlert,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { OpsCourseCard, OpsModuleCallout } from './useWorkspaceOpsData';

const PAGE_SIZE = 5;

type TrainingInProgressNoticeProps = {
  courses: OpsCourseCard[];
  lowPassModules?: OpsModuleCallout[];
  className?: string;
  /** Match Recent activity card chrome when embedded beside Company Information. */
  embedded?: boolean;
};

/**
 * Notification-style training list — shown when Recent activity is empty.
 * Visual language mirrors the Notifications inbox alert rows.
 */
export function TrainingInProgressNotice({
  courses,
  lowPassModules = [],
  className,
  embedded = false,
}: TrainingInProgressNoticeProps) {
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(courses.length / PAGE_SIZE));
  const pageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return courses.slice(start, start + PAGE_SIZE);
  }, [courses, page]);

  return (
    <section
      aria-label="Training in progress"
      className={cn('flex h-full min-h-0 w-full flex-col text-foreground', className)}
    >
      <div className="mb-4 flex shrink-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            className={cn(
              'font-semibold tracking-tight text-foreground',
              embedded ? 'text-sn-sm' : 'text-base',
            )}
          >
            Training in progress
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Courses assigned to your team — open one to coach or adjust.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {courses.length > 0 ? (
            <Badge variant="secondary">
              {courses.length} {courses.length === 1 ? 'course' : 'courses'}
            </Badge>
          ) : null}
          <Link
            href="/library?tab=courses"
            className="text-sn-xs font-medium text-[color:var(--blue)] hover:opacity-80"
          >
            View all
          </Link>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {!courses.length ? (
          <div className="flex items-start gap-3.5 rounded-xl px-1 py-4">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-sky-50 text-sky-700 ring-1 ring-sky-100 dark:bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s3))] dark:text-[color:var(--blue)] dark:ring-0">
              <GraduationCap className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sn-sm font-semibold text-foreground">Create your first course</p>
              <p className="mt-1 text-sn-xs leading-snug text-muted-foreground">
                Turn company knowledge into practice for new reps.
              </p>
              <Link
                href="/library/create?cohort=new_hire&from=workspace"
                className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[color:var(--blue)] px-3.5 py-2 text-sn-xs font-semibold text-white"
              >
                <Plus className="size-3.5" aria-hidden />
                Create course
              </Link>
            </div>
          </div>
        ) : (
          <ul className="flex flex-col gap-1">
            {pageItems.map((c) => {
              const hot = c.passRate != null && c.passRate < 60;
              return (
                <li key={c.id}>
                  <Link
                    href={c.href}
                    className="group flex w-full items-center gap-3.5 rounded-xl px-2 py-3.5 transition-colors hover:bg-[#f4f6f8] dark:hover:bg-white/[0.05]"
                  >
                    <span
                      className={cn(
                        'flex size-9 shrink-0 items-center justify-center rounded-[10px] ring-1',
                        hot
                          ? 'bg-amber-50 text-amber-800 ring-amber-100 dark:bg-[color:color-mix(in_oklab,var(--a)_20%,var(--s3))] dark:text-[color:var(--a)] dark:ring-0'
                          : 'bg-sky-50 text-sky-700 ring-sky-100 dark:bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s3))] dark:text-[color:var(--blue)] dark:ring-0',
                      )}
                    >
                      {hot ? (
                        <TriangleAlert className="size-4" aria-hidden />
                      ) : (
                        <BookOpen className="size-4" aria-hidden />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sn-sm font-medium leading-snug text-foreground">
                        {c.title}
                      </span>
                      <span className="mt-1 block truncate text-sn-xs leading-snug text-muted-foreground">
                        <span className="font-medium text-foreground">{c.completionPct}%</span> complete
                        {c.passRate != null ? (
                          <>
                            {' '}
                            · pass{' '}
                            <span
                              className={cn(
                                'font-medium',
                                hot
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-foreground',
                              )}
                            >
                              {c.passRate}%
                            </span>
                          </>
                        ) : null}
                        {' · '}
                        {c.repsAssigned} assigned
                      </span>
                    </span>
                    <span className="shrink-0 pl-2 text-sn-xs tabular-nums text-muted-foreground">
                      {c.completionPct}%
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        {lowPassModules.length > 0 ? (
          <div className="mt-3 flex items-start gap-3 rounded-xl bg-amber-50/80 px-3 py-3 ring-1 ring-amber-100 dark:bg-[color:color-mix(in_oklab,var(--a)_14%,var(--s3))] dark:ring-0">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-amber-100 text-amber-800 dark:bg-[color:color-mix(in_oklab,var(--a)_22%,transparent)] dark:text-[color:var(--a)]">
              <TriangleAlert className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sn-sm font-semibold text-amber-900 dark:text-amber-300">
                Lowest pass-rate modules
              </p>
              <ul className="mt-1.5 space-y-1.5">
                {lowPassModules.slice(0, 3).map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2 text-sn-xs">
                    <Link
                      href={m.href}
                      className="truncate font-medium text-foreground hover:underline"
                    >
                      {m.title}
                    </Link>
                    <span className="shrink-0 tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                      {m.passRate}%
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}
      </div>

      {courses.length > PAGE_SIZE ? (
        <div className="mt-4 flex shrink-0 items-center justify-between gap-3 border-t border-border pt-3">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-sn-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-40"
          >
            <ChevronLeft className="size-3.5" aria-hidden />
            Prev
          </button>
          <span className="text-sn-xs tabular-nums text-muted-foreground">
            {page} / {pageCount}
          </span>
          <button
            type="button"
            disabled={page >= pageCount}
            onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-sn-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-40"
          >
            Next
            <ChevronRight className="size-3.5" aria-hidden />
          </button>
        </div>
      ) : null}
    </section>
  );
}
