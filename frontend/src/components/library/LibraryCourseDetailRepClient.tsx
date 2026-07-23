'use client'

import { useCallback, useEffect, useMemo, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  BookOpen,
  Clock,
  FileText,
  Play,
  Users,
} from 'lucide-react'
import { LibraryCourseAboutTab } from '@/components/library/LibraryCourseAboutTab'
import { LibraryCourseCurriculum } from '@/components/library/LibraryCourseCurriculum'
import { RouteMorphLoading } from '@/components/ui/route-morph-loading'
import { ENTERPRISE_MAIN_SCROLL_CLASS } from '@/components/layout/enterprisePageChrome'
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens'
import type { ModuleSummary, ProgressOverview } from '@/features/hatch-learning/api'
import { REP_HOME_PROGRAMS_PATH } from '@/features/home/repHomeProgramsConstants'
import { pickResumeModule } from '@/features/home/repHomeResumeUtils'
import { isModuleUnlocked } from '@/features/hatch-learning/sequentialAccess'
import {
  countLessons,
  deriveCourseIncludes,
  resolveCourseDuration,
} from '@/lib/library/courseDetailDerivations'
import { libraryAudienceReviewLabel } from '@/lib/library/libraryAudienceLabels'
import { formatLibraryCourseTitle } from '@/lib/library/libraryCourseDisplay'
import {
  fetchLibraryCourseDetailBundle,
  LIBRARY_COURSE_DETAIL_GC_MS,
  LIBRARY_COURSE_DETAIL_STALE_MS,
  libraryCourseDetailQueryKey,
  type LibraryCourseDetailData,
} from '@/lib/library/fetchLibraryCourseDetail'
import { cn } from '@/lib/utils'

type HatchCourseDetailPayload = {
  id: string
  title: string
  description?: string | null
  status: string
  library_audience?: string | null
  modules: LibraryCourseDetailData['modules']
  updated_at?: string
  stale_module_count?: number
}

const PAGE_SHELL = 'flex min-h-0 min-w-0 flex-1 flex-col overflow-x-clip bg-[color:var(--bg)]'
const PAGE_SCROLL = cn(
  ENTERPRISE_MAIN_SCROLL_CLASS,
  'sn-v3-scrollbar gap-0 px-0 pb-12 pt-0 sm:pt-0 sm:pb-14',
)
const BTN_PRIMARY =
  'inline-flex h-9 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3.5 text-[13px] font-semibold text-[color:var(--color-primary-text)] outline-none transition-opacity duration-150 hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--bg)] disabled:opacity-50'

function CourseDetailShell({ children }: { children: ReactNode }) {
  return <div className={PAGE_SHELL}>{children}</div>
}

function StatChip({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] tracking-[-0.01em] text-[color:var(--t2)]">
      <span className="text-[color:var(--t3)]" aria-hidden="true">
        {icon}
      </span>
      {label}
    </span>
  )
}

function courseToPayload(course: LibraryCourseDetailData): HatchCourseDetailPayload {
  return {
    id: course.id,
    title: formatLibraryCourseTitle(course.title),
    description: course.description,
    status: course.status,
    library_audience: course.library_audience,
    updated_at: course.updated_at,
    stale_module_count: course.stale_module_count,
    modules: course.modules,
  }
}

/** First module the rep can open (respects sequential lock). */
function pickRepStartModule(modules: ModuleSummary[]): ModuleSummary | null {
  const sorted = [...modules].sort((a, b) => a.order_index - b.order_index)
  if (!sorted.length) return null
  const resume = pickResumeModule(sorted)
  if (resume && !resume.is_locked) return resume
  return (
    sorted.find((m) => !m.is_locked && m.progress_status !== 'completed') ??
    sorted.find((m) => !m.is_locked) ??
    null
  )
}

function repStartButtonLabel(
  progress: ProgressOverview | null,
  startModule: ModuleSummary | null,
): string {
  if (!startModule) return 'Start'
  if (progress && progress.progress_percent >= 100) return 'Review'
  if (startModule.progress_status === 'in_progress') return 'Resume'
  if ((startModule.blocks_completed ?? 0) > 0) return 'Continue'
  return 'Start'
}

type CourseDetailQueryResult = {
  payload: HatchCourseDetailPayload
  progress: ProgressOverview | null
}

async function fetchRepCourseDetail(courseId: string): Promise<CourseDetailQueryResult> {
  const bundle = await fetchLibraryCourseDetailBundle(courseId, {
    loadProgress: true,
    repView: true,
  })
  return {
    payload: courseToPayload(bundle.course),
    progress: bundle.progress,
  }
}

const REP_QUERY_MODE = 'rep' as const

/** Sales rep course detail — same layout as admin “View course”, with learn CTAs. */
export function LibraryCourseDetailRepClient({ courseId }: { courseId: string }) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const backHref = REP_HOME_PROGRAMS_PATH

  const detailQuery = useQuery({
    queryKey: libraryCourseDetailQueryKey(courseId, REP_QUERY_MODE),
    queryFn: () => fetchRepCourseDetail(courseId),
    staleTime: LIBRARY_COURSE_DETAIL_STALE_MS,
    gcTime: LIBRARY_COURSE_DETAIL_GC_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })

  const data = detailQuery.data?.payload ?? null
  const progress = detailQuery.data?.progress ?? null
  const loading = detailQuery.isPending && !detailQuery.data
  const err =
    detailQuery.error instanceof Error
      ? detailQuery.error.message
      : detailQuery.isError
        ? 'Could not load course'
        : null

  useEffect(() => {
    const invalidate = () => {
      void queryClient.invalidateQueries({
        queryKey: libraryCourseDetailQueryKey(courseId, REP_QUERY_MODE),
      })
    }
    window.addEventListener('hatch-enrollments-changed', invalidate)
    window.addEventListener('focus', invalidate)
    return () => {
      window.removeEventListener('hatch-enrollments-changed', invalidate)
      window.removeEventListener('focus', invalidate)
    }
  }, [courseId, queryClient])

  const sortedMods = useMemo(() => {
    const mods = data?.modules ?? []
    return [...mods].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
  }, [data?.modules])

  const progressModules = useMemo(() => progress?.modules ?? [], [progress?.modules])
  const progressInOrder = useMemo(
    () => [...progressModules].sort((a, b) => a.order_index - b.order_index),
    [progressModules],
  )
  const startModule = useMemo(() => pickRepStartModule(progressModules), [progressModules])
  /** Required when the learner has multiple active enrollments. */
  const learnScopeQuery = useMemo(() => {
    const params = new URLSearchParams()
    if (courseId) params.set('course_id', courseId)
    const enrollmentId = progress?.enrollment_id?.trim()
    if (enrollmentId) params.set('enrollment_id', enrollmentId)
    const q = params.toString()
    return q ? `?${q}` : ''
  }, [courseId, progress?.enrollment_id])
  const moduleLearnHref = useCallback(
    (moduleId: string) =>
      `/hatch/learn/modules/${encodeURIComponent(moduleId)}${learnScopeQuery}`,
    [learnScopeQuery],
  )
  const startHref = useMemo(() => {
    if (sortedMods.length === 0) return null
    if (startModule) return moduleLearnHref(startModule.id)
    const first = sortedMods[0]
    return first ? moduleLearnHref(first.id) : null
  }, [sortedMods, startModule, moduleLearnHref])
  const startLabel = repStartButtonLabel(progress, startModule)

  const totalLessons = useMemo(() => countLessons(sortedMods), [sortedMods])
  const duration = useMemo(() => resolveCourseDuration(sortedMods), [sortedMods])
  const includes = useMemo(() => deriveCourseIncludes(sortedMods), [sortedMods])
  const isNewHire = data?.library_audience === 'new_hire'
  const aud = libraryAudienceReviewLabel(data?.library_audience)

  const openLearnModule = (moduleId: string) => {
    const prog = progressInOrder.find((m) => m.id === moduleId)
    if (prog && !isModuleUnlocked(prog, progressInOrder)) return
    router.push(moduleLearnHref(moduleId))
  }

  if (loading) {
    return (
      <CourseDetailShell>
        <div className={cn(PAGE_SCROLL, 'flex min-h-0 flex-1')} aria-busy="true">
          <RouteMorphLoading label="Loading course" variant="embedded" />
        </div>
      </CourseDetailShell>
    )
  }

  if (err || !data) {
    const errLine =
      err && err !== 'Not Found' && err !== 'Not found'
        ? err
        : 'This course is missing or you may not have access.'
    return (
      <CourseDetailShell>
        <div className={cn(PAGE_SCROLL, 'flex flex-col items-center justify-center gap-3 text-center')}>
          <p className="text-[17px] font-semibold text-[color:var(--t1)]">We couldn’t open this course</p>
          <p className="max-w-md text-[14px] leading-relaxed text-[color:var(--t2)]">{errLine}</p>
          <Link
            href={backHref}
            className="mt-2 text-[13px] font-semibold text-[color:var(--blue)] hover:underline"
          >
            ← Back to courses
          </Link>
        </div>
      </CourseDetailShell>
    )
  }

  const description =
    data.description?.trim() ||
    'Work through modules in order — lessons, practice, and certification unlock as you go.'

  return (
    <CourseDetailShell>
      <div className={PAGE_SCROLL}>
        <header className="shrink-0 antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
          <div className={cn('mx-auto w-full px-7 pb-0 pt-7', WORKSPACE_CONTENT_MAX)}>
            <Link
              href={backHref}
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[color:var(--t3)] transition-colors duration-150 hover:text-[color:var(--t2)]"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Courses
            </Link>

            <div className="mt-5 flex items-start justify-between gap-6 pb-4">
              <div className="min-w-0 flex-1">
                <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
                  {isNewHire ? 'Sales ramp program' : 'Training program'}
                </p>
                <h1 className="mb-2 text-[30px] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                  {data.title}
                </h1>
                <p className="mb-3 max-w-2xl text-[13px] font-normal leading-snug tracking-[-0.01em] text-[color:var(--t2)]">
                  {description}
                </p>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  <StatChip
                    icon={<BookOpen className="size-3.5" />}
                    label={`${sortedMods.length} modules`}
                  />
                  <StatChip
                    icon={<FileText className="size-3.5" />}
                    label={`${totalLessons} lessons`}
                  />
                  {duration.chipLabel ? (
                    <StatChip icon={<Clock className="size-3.5" />} label={duration.chipLabel} />
                  ) : null}
                  {aud ? <StatChip icon={<Users className="size-3.5" />} label={aud} /> : null}
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 pt-1">
                {startHref ? (
                  <Link href={startHref} className={BTN_PRIMARY}>
                    <Play className="size-3.5" aria-hidden="true" />
                    {startLabel}
                  </Link>
                ) : null}
              </div>
            </div>
          </div>
        </header>

        <div className={cn('mx-auto w-full space-y-10 px-7 pb-8 pt-3', WORKSPACE_CONTENT_MAX)}>
          <LibraryCourseAboutTab
            description={description}
            updatedAt={data.updated_at}
            audienceLabel={aud}
            isNewHire={Boolean(isNewHire)}
            statusLabel=""
            statusClassName=""
            modules={sortedMods}
            totalLessons={totalLessons}
            includes={includes}
            isRep
            courseId={courseId}
            progress={progress}
            progressModules={progressModules}
            progressLoading={loading}
            inPanel
          />
          <LibraryCourseCurriculum
            courseId={courseId}
            modules={sortedMods}
            editable={false}
            learnerMode
            progressModules={progressModules}
            onChanged={() => undefined}
            onOpenModule={openLearnModule}
            lessonHref={moduleLearnHref}
          />
        </div>
      </div>
    </CourseDetailShell>
  )
}
