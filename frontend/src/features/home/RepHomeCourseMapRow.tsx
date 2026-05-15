'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { BookOpen } from 'lucide-react';
import {
  getProgress,
  listHatchEnrollments,
  type HatchEnrollmentListItem,
  type ProgressOverview,
} from '@/features/hatch-learning/api';
import { SalesModuleCardsGrid } from '@/features/hatch-learning/components/SalesModuleCardsGrid';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { REP_HOME_ENROLLMENT_EVENT, dispatchRepHomeEnrollmentChanged } from '@/features/home/repHomeEnrollmentSync';

const LEARN_PROGRESS_STALE_MS = 30_000;
const COMPLETED_STATUS = 'completed';

function parseEnrollmentsList(res: {
  status: number;
  error: string | null;
  data: HatchEnrollmentListItem[] | null;
}): HatchEnrollmentListItem[] {
  if (res.error) throw new Error(res.error);
  return res.data ?? [];
}

function parseLearnProgress(res: {
  status: number;
  error: string | null;
  data: ProgressOverview | null;
}): ProgressOverview | null {
  if (res.status === 404) return null;
  if (res.error && /no active enrollment/i.test(res.error)) return null;
  if (res.error) throw new Error(res.error);
  return res.data;
}

export function RepHomeCourseMapRow() {
  const router = useRouter();
  const { user, initialized: authInitialized } = useAuthStore();
  const [moduleFilter, setModuleFilter] = useState<'all' | 'new' | 'completed' | 'left'>('all');
  const [eventEnrollmentId, setEventEnrollmentId] = useState<string | null>(null);

  useEffect(() => {
    const onChanged = (e: Event) => {
      const id = (e as CustomEvent<{ enrollmentId?: string }>).detail?.enrollmentId;
      if (typeof id === 'string' && id.length > 0) setEventEnrollmentId(id);
    };
    window.addEventListener(REP_HOME_ENROLLMENT_EVENT, onChanged);
    return () => window.removeEventListener(REP_HOME_ENROLLMENT_EVENT, onChanged);
  }, []);

  const enrollmentsQuery = useQuery({
    queryKey: ['hatch-enrollments', user?.id],
    queryFn: async () => {
      const res = await listHatchEnrollments();
      return parseEnrollmentsList(res);
    },
    enabled: Boolean(user?.id && authInitialized),
    staleTime: LEARN_PROGRESS_STALE_MS,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });

  const enrollments = useMemo(() => {
    const raw = enrollmentsQuery.data ?? [];
    return raw.filter((e) => typeof e.enrollment_id === 'string' && e.enrollment_id.trim().length > 0);
  }, [enrollmentsQuery.data]);

  const effectiveEnrollmentId = useMemo(() => {
    if (!enrollments.length) return null;
    if (eventEnrollmentId && enrollments.some((e) => e.enrollment_id === eventEnrollmentId)) {
      return eventEnrollmentId;
    }
    if (typeof window !== 'undefined' && user?.id) {
      const stored = localStorage.getItem(`sn.repHome.enrollment.${user.id}`);
      if (stored && enrollments.some((e) => e.enrollment_id === stored)) return stored;
    }
    return enrollments[0]?.enrollment_id ?? null;
  }, [enrollments, eventEnrollmentId, user?.id]);

  const progressQuery = useQuery({
    queryKey: ['hatch-learn-progress', user?.id, effectiveEnrollmentId],
    queryFn: async () => {
      const res = await getProgress(effectiveEnrollmentId);
      return parseLearnProgress(res);
    },
    enabled: Boolean(user?.id && authInitialized && effectiveEnrollmentId),
    staleTime: LEARN_PROGRESS_STALE_MS,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });

  const learn = progressQuery.data ?? null;

  const selectEnrollment = (id: string) => {
    if (user?.id) localStorage.setItem(`sn.repHome.enrollment.${user.id}`, id);
    setEventEnrollmentId(id);
    dispatchRepHomeEnrollmentChanged(id);
  };

  const sortedModules = useMemo(
    () => [...(learn?.modules ?? [])].sort((a, b) => a.order_index - b.order_index),
    [learn?.modules],
  );

  const recentlyAddedModules = useMemo(() => {
    return [...sortedModules]
      .sort((a, b) => b.order_index - a.order_index)
      .slice(0, 4)
      .filter((m) => m.progress_status !== COMPLETED_STATUS)
      .sort((a, b) => a.order_index - b.order_index);
  }, [sortedModules]);

  const filteredModules = useMemo(() => {
    if (moduleFilter === 'all') return sortedModules;
    if (moduleFilter === 'completed') return sortedModules.filter((m) => m.progress_status === COMPLETED_STATUS);
    if (moduleFilter === 'new') return recentlyAddedModules;
    return sortedModules.filter((m) => m.progress_status !== COMPLETED_STATUS);
  }, [moduleFilter, sortedModules, recentlyAddedModules]);

  if (!authInitialized || !user?.id) return null;

  if (enrollmentsQuery.isFetching && enrollmentsQuery.data === undefined && !enrollmentsQuery.isError) {
    return (
      <section
        id="rep-course-map"
        className="mx-auto w-full max-w-[min(100%,72rem)] shrink-0 scroll-mt-[calc(52px+1.25rem)] px-6 pb-10 pt-2 sm:px-8 sm:scroll-mt-28"
        aria-label="Course map"
      >
        <Skeleton className="h-[280px] w-full rounded-2xl bg-[color:var(--s2)]/90" />
      </section>
    );
  }

  if (enrollmentsQuery.isError) return null;

  if (!enrollments.length) {
    return (
      <section
        id="rep-course-map"
        className="mx-auto w-full max-w-[min(100%,72rem)] shrink-0 scroll-mt-[calc(52px+1.25rem)] px-6 pb-10 pt-2 sm:px-8 sm:scroll-mt-28"
        aria-label="Course map"
      >
        <div
          className={cn(
            'rounded-2xl bg-[color:var(--s2)] p-6 sm:p-8',
            'ring-1 ring-inset ring-white/[0.09]',
            'shadow-[0_1px_0_0_rgba(255,255,255,0.06)_inset,0_12px_40px_-16px_rgba(0,0,0,0.55)]',
          )}
        >
          <h2 className="text-[1.0625rem] font-semibold tracking-[-0.022em] text-[color:var(--t1)] sm:text-[1.125rem]">
            No assigned course yet
          </h2>
          <p className="mt-2 max-w-md text-[13px] leading-relaxed text-[color:var(--t2)]">
            When your admin enrolls you in a course, your path will show here. You can still use the Training Hub for
            practice.
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Link
              href="/training"
              className="inline-flex h-11 items-center justify-center rounded-xl bg-[color:var(--blue)] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
            >
              Training hub
            </Link>
          </div>
        </div>
      </section>
    );
  }

  if (progressQuery.isFetching && progressQuery.data === undefined && !progressQuery.isError) {
    return (
      <section
        id="rep-course-map"
        className="mx-auto w-full max-w-[min(100%,72rem)] shrink-0 scroll-mt-[calc(52px+1.25rem)] px-6 pb-10 pt-2 sm:px-8 sm:scroll-mt-28"
      >
        <Skeleton className="h-[min(360px,50vh)] w-full max-w-[1080px] rounded-2xl bg-[color:var(--s2)]/90" />
      </section>
    );
  }

  const hasModules = Boolean(learn && learn.total_modules > 0);

  if (!hasModules) {
    return (
      <section
        id="rep-course-map"
        className="mx-auto w-full max-w-[min(100%,72rem)] shrink-0 scroll-mt-[calc(52px+1.25rem)] px-6 pb-10 pt-2 sm:px-8 sm:scroll-mt-28"
        aria-label="Course map"
      >
        <div
          className={cn(
            'flex flex-col items-center justify-center gap-3 rounded-2xl px-6 py-14 text-center',
            'bg-[color:var(--s2)] ring-1 ring-inset ring-white/[0.08]',
          )}
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[color:var(--s3)] text-[color:var(--blue)] ring-1 ring-inset ring-white/[0.06]">
            <BookOpen className="h-6 w-6" strokeWidth={1.5} />
          </div>
          <p className="max-w-sm text-[13px] leading-relaxed text-[color:var(--t2)]">
            No published modules for this enrollment yet. Check back here when your admin adds content to the path.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section
      id="rep-course-map"
      className="mx-auto w-full max-w-[min(100%,72rem)] shrink-0 scroll-mt-[calc(52px+1.25rem)] px-6 pb-10 pt-2 sm:px-8 sm:scroll-mt-28"
      aria-label="Course map"
    >
      {enrollments.length > 1 && effectiveEnrollmentId ? (
        <div className="mb-4 flex w-full sm:mb-5 sm:justify-end">
          <div className="w-full sm:w-auto sm:min-w-[14rem] sm:max-w-[22rem]">
            <Select value={effectiveEnrollmentId} onValueChange={selectEnrollment}>
              <SelectTrigger
                aria-label="Choose course enrollment"
                className={cn(
                  'min-h-[3.25rem] w-full min-w-0 justify-between rounded-xl border border-white/[0.12] bg-[color:var(--s3)]',
                  'py-2.5 pl-3 pr-3 text-left text-[13px] font-semibold text-[color:var(--t1)] shadow-none',
                  'whitespace-normal [&>span]:line-clamp-2',
                  'hover:border-white/[0.18] hover:bg-[color:var(--s2)]',
                  'focus-visible:border-[color:var(--blue)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/28',
                  'data-[state=open]:border-[color:var(--blue)]/40',
                )}
              >
                <SelectValue placeholder="Select a course" />
              </SelectTrigger>
              <SelectContent
                position="popper"
                sideOffset={6}
                className={cn(
                  'z-[80] max-h-[min(320px,70vh)] rounded-xl border border-white/[0.12]',
                  'bg-[color:var(--s2)] text-[color:var(--t1)] shadow-xl',
                )}
              >
                {enrollments.map((e) => (
                  <SelectItem
                    key={e.enrollment_id}
                    value={e.enrollment_id}
                    className="cursor-pointer rounded-lg py-2.5 pr-9 text-[13px] focus:bg-[color:var(--blue)]/12 focus:text-[color:var(--t1)]"
                  >
                    {e.course_title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all' as const, label: 'Course map' },
            { id: 'new' as const, label: 'Newly added' },
            { id: 'completed' as const, label: 'Completed' },
            { id: 'left' as const, label: 'Remaining' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setModuleFilter(tab.id)}
            className={cn(
              'rounded-full border px-3.5 py-2 text-[11px] font-semibold transition-colors',
              moduleFilter === tab.id
                ? 'border-[color:var(--blue)]/50 bg-[color:var(--s3)] text-[color:var(--t1)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]'
                : 'border-[color:var(--line2)] bg-transparent text-[color:var(--t2)] hover:border-white/[0.14] hover:text-[color:var(--t1)]',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="pt-5">
        {filteredModules.length ? (
          <SalesModuleCardsGrid
            modules={filteredModules}
            allModules={sortedModules}
            showRoad={moduleFilter === 'all'}
            compact
            onOpenModule={(moduleId) => router.push(`/hatch/learn/modules/${moduleId}`)}
          />
        ) : (
          <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-8 text-center text-[12px] text-[color:var(--t3)]">
            No modules in this filter.
          </div>
        )}
      </div>
    </section>
  );
}
