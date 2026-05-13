'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  Map,
  GraduationCap,
  Play,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { HatchLearnHomeSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { WorkspaceNotificationsIconLink } from '@/components/layout/WorkspaceNotificationsIconLink';
import { WorkspaceSettingsIconLink } from '@/components/layout/WorkspaceSettingsIconLink';
import {
  getMyEnrollments,
  getProgress,
  type MyEnrollmentSummary,
  type ProgressOverview,
} from '@/features/hatch-learning/api';
import {
  COURSE_BROWSE_CARD_MIN_H,
  courseBrowseCardBodyClassName,
  courseBrowseCardDescSlotClassName,
  courseBrowseCardDescTextClassName,
  courseBrowseCardHeroClassName,
  courseBrowseCardProgressMetaClassName,
  courseBrowseCardProgressTrackClassName,
  courseBrowseCardTitleClassName,
} from '@/features/hatch-learning/courseBrowseCardStyles';
import { CourseCardHeroSvg } from '@/features/hatch-learning/components/CourseCardHeroSvg';
import { SalesModuleCardsGrid } from '@/features/hatch-learning/components/SalesModuleCardsGrid';

const COMPLETED_STATUS = 'completed';

const DASH_BUTTON_CLASS = cn(
  'border-0 !bg-[color:var(--sn-dash-brand)] !text-white',
  'shadow-[0_2px_10px_rgba(79,142,247,0.35)]',
  'hover:!bg-[color:var(--sn-dash-brand-hover)] hover:!text-white hover:shadow-[0_4px_14px_rgba(79,142,247,0.4)] hover:opacity-100',
  'focus-visible:ring-[color:var(--sn-dash-brand)]',
);

type ActiveTab = 'courses' | 'map';

// ── Course card ───────────────────────────────────────────────
function CourseCard({
  course,
  isSelected,
  onViewMap,
}: {
  course: MyEnrollmentSummary;
  isSelected: boolean;
  onViewMap: () => void;
}) {
  const pct = Math.min(100, Math.max(0, Math.round(course.progress_percent ?? 0)));
  const isCompleted = course.status === COMPLETED_STATUS;
  const detailHref = `/hatch/learn/courses/${encodeURIComponent(course.course_id)}`;

  return (
    <div
      className={cn(
        'relative flex h-full w-full flex-col overflow-hidden rounded-lg border bg-[color:var(--s1)] transition-all duration-200',
        COURSE_BROWSE_CARD_MIN_H,
        'border-[color:var(--line2)]',
        isSelected && 'border-[color:var(--bb)] ring-1 ring-[color:var(--blue)]/20',
      )}
    >
      <Link
        href={detailHref}
        className="block shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--bg)]"
      >
        <div className={courseBrowseCardHeroClassName}>
          <div
            className="pointer-events-none absolute inset-0 z-0 bg-gradient-to-t from-[color:var(--s1)] via-transparent to-transparent opacity-80"
            aria-hidden
          />
          <CourseCardHeroSvg courseKey={course.course_id} className="relative z-[1] h-full w-full" />
          <div className="absolute right-2.5 top-2.5 z-[2]">
            {isCompleted ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)]/90 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--g)] backdrop-blur-sm">
                <CheckCircle2 className="h-2.5 w-2.5" strokeWidth={2.5} />
                Done
              </span>
            ) : pct > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[color:var(--bb)] bg-[color:var(--s1)]/90 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--blue)] backdrop-blur-sm">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[color:var(--blue)] opacity-60" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[color:var(--blue)]" />
                </span>
                In progress
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)]/90 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t3)] backdrop-blur-sm">
                Not started
              </span>
            )}
          </div>
        </div>
      </Link>

      <div className={courseBrowseCardBodyClassName}>
        <Link href={detailHref} className="block min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--bg)]">
          <div className="flex items-start justify-between gap-2">
            <p className={cn(courseBrowseCardTitleClassName, 'min-w-0 flex-1')}>{course.course_title}</p>
            <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--t2)]" aria-hidden />
          </div>
          <div className={courseBrowseCardDescSlotClassName}>
            {course.course_description ? (
              <p className={courseBrowseCardDescTextClassName}>{course.course_description}</p>
            ) : null}
          </div>
        </Link>

        <div className="mt-auto flex items-center gap-2 pt-1">
          <div className={courseBrowseCardProgressTrackClassName}>
            <div
              className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className={courseBrowseCardProgressMetaClassName}>
            {course.completed_modules}/{Math.max(1, course.total_modules)} · {pct}%
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <Link
            href={detailHref}
            className="inline-flex items-center gap-1 text-[10px] font-medium text-[color:var(--t3)] underline-offset-2 hover:text-[color:var(--t1)] hover:underline sm:text-[11px]"
          >
            <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} aria-hidden />
            ~{course.total_modules * 20} min
          </Link>
          <button
            type="button"
            onClick={onViewMap}
            className={cn(
              'relative z-10 inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-semibold transition-all',
              isSelected
                ? 'border-[color:var(--bb)] bg-[color:var(--blue)]/14 text-[color:var(--blue)]'
                : 'border-[color:var(--line2)] bg-transparent text-[color:var(--t2)] hover:border-[color:var(--bb)] hover:text-[color:var(--blue)]',
            )}
          >
            <Map className="h-3.5 w-3.5" strokeWidth={1.8} />
            {isSelected ? 'Map' : 'View map'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Course map content ────────────────────────────────────────
function CourseMapContent({
  courseId,
  courseTitle,
}: {
  courseId: string;
  courseTitle: string;
}) {
  const router = useRouter();
  const [moduleFilter, setModuleFilter] = useState<'all' | 'new' | 'completed' | 'left'>('all');

  const progressQuery = useQuery({
    queryKey: ['hatch-learn-main-progress', courseId],
    queryFn: async () => {
      const res = await getProgress(courseId);
      if (res.error) throw new Error(res.error);
      return res.data as ProgressOverview | null;
    },
    enabled: Boolean(courseId),
    staleTime: 30_000,
  });

  const progress = progressQuery.data ?? null;

  const sortedModules = useMemo(
    () => [...(progress?.modules ?? [])].sort((a, b) => a.order_index - b.order_index),
    [progress?.modules],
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

  const pct = Math.min(100, Math.max(0, Math.round(progress?.progress_percent ?? 0)));

  if (progressQuery.isPending) {
    return (
      <div className="animate-pulse space-y-4 py-8">
        <div className="h-6 w-48 rounded-lg bg-[color:var(--s3)]" />
        <div className="grid grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-[220px] rounded-xl bg-[color:var(--s3)]" />
          ))}
        </div>
      </div>
    );
  }

  if (progressQuery.isError) {
    return (
      <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
        {(progressQuery.error as Error)?.message || 'Could not load this course map.'}
      </div>
    );
  }

  if (!progress || !sortedModules.length) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)]">
          <Map className="h-5 w-5 text-[color:var(--t3)]" />
        </div>
        <p className="text-[14px] font-medium text-[color:var(--t1)]">No modules yet</p>
        <p className="mt-1 text-[12px] text-[color:var(--t3)]">Modules will appear here once your admin sets up this course.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Course summary bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-4 py-3">
        <div className="flex items-center gap-3">
          <GraduationCap className="h-4 w-4 shrink-0 text-[color:var(--blue)]" strokeWidth={1.8} />
          <div>
            <p className="text-[13px] font-semibold text-[color:var(--t1)]">{courseTitle}</p>
            <p className="text-[11px] text-[color:var(--t3)]">
              {progress.completed_modules} of {progress.total_modules} modules · {pct}%
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden w-32 sm:block">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[color:var(--s3)]">
              <div
                className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-700"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex flex-wrap items-center gap-2 px-1">
        {(
          [
            { id: 'all' as const, label: 'Course map' },
            { id: 'new' as const, label: 'Newly Added' },
            { id: 'completed' as const, label: 'Completed' },
            { id: 'left' as const, label: 'Remaining' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setModuleFilter(tab.id)}
            className={cn(
              'rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-colors',
              moduleFilter === tab.id
                ? 'border-[color:var(--bb)] bg-[color:var(--blue)]/14 text-[color:var(--t1)]'
                : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] hover:text-[color:var(--t1)]',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Original SalesModuleCardsGrid — untouched */}
      {filteredModules.length ? (
        <div className="pt-2">
          <SalesModuleCardsGrid
            modules={filteredModules}
            allModules={sortedModules}
            showRoad={moduleFilter === 'all'}
            preferModuleTitles
            onOpenModule={(moduleId) => {
              router.push(`/hatch/learn/modules/${moduleId}`);
            }}
          />
        </div>
      ) : (
        <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-8 text-center text-[12px] text-[color:var(--t3)]">
          No modules in this filter.
        </div>
      )}
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────
function HatchLearnOverviewInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawCourseId = searchParams.get('course_id');

  const [activeTab, setActiveTab] = useState<ActiveTab>('courses');
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);

  const enrollmentsQuery = useQuery({
    queryKey: ['hatch-my-enrollments-learn'],
    queryFn: async () => {
      const res = await getMyEnrollments();
      return (res.data ?? []) as MyEnrollmentSummary[];
    },
    staleTime: 60_000,
  });

  const apiCourses = enrollmentsQuery.data ?? [];

  const displayCourses = apiCourses;

  // Auto-select first in-progress course on load
  useEffect(() => {
    if (!displayCourses.length) return;
    if (rawCourseId && displayCourses.some((c) => c.course_id === rawCourseId)) {
      setSelectedCourseId(rawCourseId);
      return;
    }
    const inProgress = displayCourses.find(
      (c) => c.progress_percent > 0 && c.status !== COMPLETED_STATUS,
    );
    setSelectedCourseId((inProgress ?? displayCourses[0]).course_id);
  }, [displayCourses, rawCourseId]);

  const handleViewMap = (courseId: string) => {
    setSelectedCourseId(courseId);
    setActiveTab('map');
    router.replace(`/hatch/learn?course_id=${encodeURIComponent(courseId)}`, { scroll: false });
  };

  const selectedCourse = displayCourses.find((c) => c.course_id === selectedCourseId);
  const completedCount = displayCourses.filter((c) => c.status === COMPLETED_STATUS).length;

  // ── Loading / error ──
  if (enrollmentsQuery.isPending)
    return <HatchLearnDashboardShell innerClassName="py-6"><HatchLearnHomeSkeleton /></HatchLearnDashboardShell>;

  if (enrollmentsQuery.isError)
    return (
      <HatchLearnDashboardShell innerClassName="py-6">
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {(enrollmentsQuery.error as Error)?.message || 'Could not load your courses.'}
        </div>
      </HatchLearnDashboardShell>
    );

  if (!displayCourses.length)
    return (
      <HatchLearnDashboardShell innerClassName="flex items-center justify-center py-20">
        <div className="max-w-sm text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[color:var(--bb)] bg-[color:var(--blue)]/10">
            <BookOpen className="h-7 w-7 text-[color:var(--blue)]" />
          </div>
          <p className="text-lg font-semibold text-[color:var(--t1)]">No courses assigned yet</p>
          <p className="mx-auto mt-2 text-sm leading-relaxed text-[color:var(--t2)]">
            Training is assigned by your admin. Once enrolled, your courses appear here. In the meantime,
            you can run scored practice with predefined scenarios in the practice hub.
          </p>
          <Button asChild className={cn('mt-6 rounded-xl', DASH_BUTTON_CLASS)}>
            <Link href="/training">
              <Play className="mr-2 h-4 w-4" strokeWidth={2} aria-hidden />
              Practice
            </Link>
          </Button>
        </div>
      </HatchLearnDashboardShell>
    );

  return (
    <HatchLearnDashboardShell innerClassName="pb-12">
      <div className="w-full space-y-6 pt-0">

        {/* Header */}
        <div className="flex items-start justify-between px-1 pt-1">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
              Training
            </p>
            <h1 className="mt-1 text-[26px] font-bold leading-[1.08] tracking-[-0.035em] text-[color:var(--t1)] sm:text-[30px]">
              My Courses
            </h1>
            <p className="mt-1 text-[13px] text-[color:var(--t2)]">
              {displayCourses.length} course{displayCourses.length !== 1 ? 's' : ''} assigned
              {completedCount > 0 && ` · ${completedCount} completed`}
            </p>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <WorkspaceNotificationsIconLink />
            <WorkspaceSettingsIconLink />
          </div>
        </div>

        {/* Tabs */}
        <div className="border-b border-[color:var(--line2)]">
          <div className="flex gap-0">
            {(
              [
                { id: 'courses' as const, label: 'My Courses', icon: BookOpen },
                { id: 'map' as const, label: 'Course Map', icon: Map },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={cn(
                  'relative flex items-center gap-2 px-4 py-3 text-[13px] font-semibold transition-colors',
                  activeTab === id
                    ? 'text-[color:var(--t1)]'
                    : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                )}
              >
                <Icon className="h-4 w-4" strokeWidth={1.8} />
                {label}
                {id === 'map' && selectedCourse && (
                  <span className="ml-1 rounded-md bg-[color:var(--s3)] px-1.5 py-0.5 text-[10px] font-medium text-[color:var(--t3)]">
                    {selectedCourse.course_title.split(' ').slice(0, 2).join(' ')}
                  </span>
                )}
                {/* Active underline */}
                {activeTab === id && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-t-full bg-[color:var(--blue)]" />
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Tab content */}
        {activeTab === 'courses' && (
          <section>
            <div
              className={cn(
                'grid items-stretch gap-4 sm:gap-5',
                displayCourses.length === 1
                  ? 'grid-cols-1 max-w-md'
                  : displayCourses.length === 2
                    ? 'grid-cols-1 sm:grid-cols-2'
                    : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3',
              )}
            >
              {displayCourses.map((course) => (
                <CourseCard
                  key={course.course_id}
                  course={course}
                  isSelected={selectedCourseId === course.course_id}
                  onViewMap={() => handleViewMap(course.course_id)}
                />
              ))}
            </div>
          </section>
        )}

        {activeTab === 'map' && (
          <section className="space-y-4">
            {/* Course selector (if multiple courses) */}
            {displayCourses.length > 1 && (
              <div className="flex flex-wrap gap-2">
                {displayCourses.map((c) => (
                  <button
                    key={c.course_id}
                    type="button"
                    onClick={() => {
                      setSelectedCourseId(c.course_id);
                      router.replace(`/hatch/learn?course_id=${encodeURIComponent(c.course_id)}`, { scroll: false });
                    }}
                    className={cn(
                      'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition-all',
                      selectedCourseId === c.course_id
                        ? 'border-[color:var(--bb)] bg-[color:var(--blue)]/14 text-[color:var(--t1)]'
                        : 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                    )}
                  >
                    {selectedCourseId === c.course_id && (
                      <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--blue)]" />
                    )}
                    {c.course_title}
                  </button>
                ))}
              </div>
            )}

            {selectedCourseId ? (
              <CourseMapContent
                courseId={selectedCourseId}
                courseTitle={selectedCourse?.course_title ?? ''}
              />
            ) : (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <Map className="mb-3 h-8 w-8 text-[color:var(--t3)]" strokeWidth={1.5} />
                <p className="text-[14px] font-medium text-[color:var(--t1)]">No course selected</p>
                <p className="mt-1 text-[12px] text-[color:var(--t3)]">Go to My Courses and click "View map" on any course.</p>
                <button
                  type="button"
                  onClick={() => setActiveTab('courses')}
                  className="mt-4 text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
                >
                  Browse courses →
                </button>
              </div>
            )}
          </section>
        )}
      </div>
    </HatchLearnDashboardShell>
  );
}

export default function HatchLearnOverviewPage() {
  return (
    <Suspense
      fallback={
        <HatchLearnDashboardShell innerClassName="py-6">
          <HatchLearnHomeSkeleton />
        </HatchLearnDashboardShell>
      }
    >
      <HatchLearnOverviewInner />
    </Suspense>
  );
}