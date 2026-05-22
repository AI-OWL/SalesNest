'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Clock,
  FileText,
  Pencil,
  UserPlus,
  Users,
} from 'lucide-react'
import {
  countLessons,
  deriveCourseIncludes,
  estimateCourseMinutes,
  formatCourseDuration,
} from '@/lib/library/courseDetailDerivations'
import { HatchCourseEnrollModal } from '@/components/library/HatchCourseEnrollModal'
import { LibraryCourseAboutTab } from '@/components/library/LibraryCourseAboutTab'
import { LibraryCourseCurriculum } from '@/components/library/LibraryCourseCurriculum'
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell'
import { ENTERPRISE_MAIN_SCROLL_CLASS } from '@/components/layout/enterprisePageChrome'
import { RouteMorphLoading } from '@/components/ui/route-morph-loading'
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens'
import { REP_HOME_PROGRAMS_PATH } from '@/features/home/repHomeProgramsConstants'
import { ensureNewHireProgram } from '@/lib/library/ensureNewHireProgram'
import { useAuthStore } from '@/store/authStore'
import { cn } from '@/lib/utils'
import {
  fetchLibraryCourseDetailBundle,
  type LibraryCourseDetailData,
} from '@/lib/library/fetchLibraryCourseDetail'
import type { ProgressOverview } from '@/features/hatch-learning/api'

function audienceLabel(tag: string | null | undefined): string | null {
  if (!tag) return null
  const map: Record<string, string> = {
    new_hire: 'New hires',
    experienced: 'Experienced reps',
    existing: 'Existing reps',
    manager: 'Managers',
    all_reps: 'All reps',
    mixed: 'Mixed audience',
    custom: 'Custom program',
  }
  return map[tag] ?? tag.replace(/_/g, ' ')
}

function statusPill(status: string) {
  const s = status.toLowerCase()
  if (s === 'published') return { label: 'Live', className: 'bg-[color:var(--gt)] text-[color:var(--g)]' }
  if (s === 'archived') return { label: 'Archived', className: 'bg-[color:var(--s4)] text-[color:var(--t2)]' }
  return { label: 'Draft', className: 'bg-[color:var(--at)] text-[color:var(--a)]' }
}

type TabId = 'curriculum' | 'about'

const PAGE_SHELL = 'flex min-h-0 min-w-0 flex-1 flex-col overflow-x-clip bg-[color:var(--bg)]'
const PAGE_SCROLL = cn(
  ENTERPRISE_MAIN_SCROLL_CLASS,
  'sn-v3-scrollbar gap-0 px-0 pb-12 pt-0 sm:pt-0 sm:pb-14',
)

function CourseDetailShell({ children }: { children: ReactNode }) {
  return <div className={PAGE_SHELL}>{children}</div>
}

/** Inline stat chip used in the header meta row */
function StatChip({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] tracking-[-0.01em] text-[color:var(--t2)]">
      <span className="text-[color:var(--t3)]" aria-hidden="true">{icon}</span>
      {label}
    </span>
  )
}

export function LibraryCourseDetailClient({ courseId }: { courseId: string }) {
  const role = useAuthStore((s) => s.role)
  const isRep = role === 'salesrep'
  const backHref = isRep ? REP_HOME_PROGRAMS_PATH : '/library?tab=courses'
  const backLabel = isRep ? 'Courses' : 'Library'
  const [data, setData] = useState<LibraryCourseDetailData | null>(null)
  const [progress, setProgress] = useState<ProgressOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)
  const [tab, setTab] = useState<TabId>('curriculum')
  const [enrollOpen, setEnrollOpen] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setErr(null)
    try {
      const bundle = await fetchLibraryCourseDetailBundle(courseId, {
        loadProgress: isRep,
        repView: isRep,
      })
      setData(bundle.course)
      setProgress(bundle.progress)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not load course')
      setData(null)
      setProgress(null)
    }
    setLoading(false)
  }, [courseId, isRep])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    const refresh = () => {
      void load()
    }
    window.addEventListener('hatch-enrollments-changed', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      window.removeEventListener('hatch-enrollments-changed', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [load])

  const newHireEnsureRef = useRef(false)
  useEffect(() => {
    if (isRep || !data || data.library_audience !== 'new_hire' || newHireEnsureRef.current) return
    const dnaBackedEmpty = [...(data.modules ?? [])].some((m) => {
      const idx = m.order_index ?? 0
      return idx >= 1 && idx <= 13 && (m.content_blocks?.length ?? 0) === 0
    })
    if (!dnaBackedEmpty) return
    newHireEnsureRef.current = true
    void (async () => { await ensureNewHireProgram(); await load() })()
  }, [data, load, isRep])

  const sortedMods = useMemo(
    () => [...(data?.modules ?? [])].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0)),
    [data?.modules],
  )
  const totalLessons = useMemo(() => countLessons(sortedMods), [sortedMods])
  const totalMinutes = useMemo(() => estimateCourseMinutes(sortedMods), [sortedMods])
  const includes = useMemo(() => deriveCourseIncludes(sortedMods), [sortedMods])
  const hatchEdit = `/hatch/admin/course/edit?courseId=${encodeURIComponent(courseId)}`
  const progressModules = progress?.modules ?? []
  const displayDescription =
    data?.description?.trim() ||
    progress?.course_description?.trim() ||
    null

  const courseProgressPct = useMemo(() => {
    if (!progress) return 0
    const total = progress.total_modules ?? sortedMods.length
    const completed =
      progress.completed_modules ??
      progressModules.filter((m) => m.progress_status === 'completed').length
    if (typeof progress.progress_percent === 'number') {
      return Math.min(100, Math.max(0, Math.round(progress.progress_percent)))
    }
    if (total <= 0) return 0
    return Math.min(100, Math.max(0, Math.round((completed / total) * 100)))
  }, [progress, sortedMods.length, progressModules])

  const completedModules =
    progress?.completed_modules ??
    progressModules.filter((m) => m.progress_status === 'completed').length
  const totalModules = progress?.total_modules ?? sortedMods.length

  if (loading) {
    if (isRep) {
      return (
        <HatchLearnDashboardShell innerClassName="!px-10 pb-16">
          <div className="sn-dashboard-readable flex min-h-[50vh] flex-col">
            <RouteMorphLoading label="Loading course" variant="embedded" />
          </div>
        </HatchLearnDashboardShell>
      )
    }
    return (
      <CourseDetailShell>
        <div className={PAGE_SCROLL} aria-busy="true">
          <div className={cn('mx-auto w-full space-y-4 px-7 pt-7', WORKSPACE_CONTENT_MAX)}>
            <div className="sn-sk h-36 rounded-[12px]" />
            <div className="sn-sk h-[480px] rounded-[12px]" />
          </div>
        </div>
      </CourseDetailShell>
    )
  }

  if (err || !data) {
    if (isRep) {
      return (
        <HatchLearnDashboardShell innerClassName="!px-10 pb-16">
          <div className="sn-dashboard-readable flex min-h-[40vh] flex-col items-center justify-center gap-3 px-6 text-center">
            <p className="text-[15px] font-medium text-[color:var(--t1)]">{err ?? 'Course not found'}</p>
            <Link
              href={backHref}
              className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[color:var(--blue)] hover:underline"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              Back to courses
            </Link>
          </div>
        </HatchLearnDashboardShell>
      )
    }
    return (
      <CourseDetailShell>
        <div className={cn(PAGE_SCROLL, 'items-center justify-center')}>
          <p className="text-[15px] font-medium text-[color:var(--t1)]">{err ?? 'Course not found'}</p>
          <Link
            href={backHref}
            className="mt-3 text-[13px] font-semibold text-[color:var(--blue)] hover:underline"
          >
            ← Back to {backLabel.toLowerCase()}
          </Link>
        </div>
      </CourseDetailShell>
    )
  }

  const aud = audienceLabel(data.library_audience)
  const isNewHire = data.library_audience === 'new_hire'
  const pill = statusPill(data.status)
  const staleCount =
    data.stale_module_count ?? sortedMods.filter((m) => m.status === 'draft' && m.dna_stale).length
  const emptyLessonModules = sortedMods.filter((m) => (m.content_blocks?.length ?? 0) === 0).length

  const tabContent = (
    <>
      {tab === 'curriculum' ? (
        <LibraryCourseCurriculum
          courseId={courseId}
          hatchEditHref={hatchEdit}
          modules={sortedMods}
          onChanged={() => void load()}
          readOnly={isRep}
          progressModules={progressModules}
          progressLoading={loading && isRep}
        />
      ) : (
        <LibraryCourseAboutTab
          description={
            displayDescription ||
            'Built from Company DNA with lessons, practice activities, and voice certification per module.'
          }
          updatedAt={data.updated_at}
          audienceLabel={aud}
          isNewHire={isNewHire}
          statusLabel={pill.label}
          statusClassName={pill.className}
          modules={sortedMods}
          totalLessons={totalLessons}
          totalMinutes={totalMinutes}
          includes={includes}
          isRep={isRep}
          progress={progress}
          progressModules={progressModules}
          progressLoading={loading && isRep}
        />
      )}
    </>
  )

  if (isRep) {
    return (
      <HatchLearnDashboardShell innerClassName="!px-10 pb-16">
        <div className="sn-dashboard-readable w-full space-y-8">
          <header className="flex flex-col gap-5 border-b border-[color:var(--line2)] pb-7 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1 space-y-1.5">
              <Link
                href={backHref}
                className="inline-flex w-fit items-center gap-1.5 text-[12px] font-semibold text-[color:var(--t2)] transition-colors hover:text-[color:var(--blue)]"
              >
                <ArrowLeft className="size-3.5 shrink-0" aria-hidden />
                Courses
              </Link>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
                {isNewHire ? 'Sales ramp' : 'Training program'}
              </p>
              <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                {data.title}
              </h1>
              {displayDescription ? (
                <p className="max-w-xl text-[13px] leading-snug text-[color:var(--t2)]">{displayDescription}</p>
              ) : null}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[12px] text-[color:var(--t2)]">
                <StatChip icon={<BookOpen className="size-3.5" />} label={`${sortedMods.length} modules`} />
                <StatChip icon={<FileText className="size-3.5" />} label={`${totalLessons} lessons`} />
                <StatChip icon={<Clock className="size-3.5" />} label={formatCourseDuration(totalMinutes)} />
                {aud ? <StatChip icon={<Users className="size-3.5" />} label={aud} /> : null}
              </div>
            </div>
            <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:items-end sm:text-right">
              <p className="text-[clamp(2rem,4vw,2.75rem)] font-bold leading-none tracking-[-0.04em] text-[color:var(--t1)] [font-variant-numeric:tabular-nums]">
                {courseProgressPct}%
              </p>
              <p className="text-[11px] font-medium text-[color:var(--t2)]">course progress</p>
              {totalModules > 0 ? (
                <p className="text-[12px] font-semibold text-[color:var(--blue)]">
                  {completedModules} of {totalModules} modules
                </p>
              ) : null}
            </div>
          </header>

          <div className="flex border-b border-[color:var(--line2)]">
            {(['curriculum', 'about'] as const).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={cn(
                  '-mb-px border-b-2 px-5 pb-2.5 pt-1 text-[13px] font-semibold capitalize transition-colors duration-150',
                  tab === id
                    ? 'border-[color:var(--blue)] text-[color:var(--blue)]'
                    : 'border-transparent text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                )}
              >
                {id === 'curriculum' ? 'Curriculum' : 'About'}
              </button>
            ))}
          </div>

          <div>{tabContent}</div>
        </div>
      </HatchLearnDashboardShell>
    )
  }

  return (
    <CourseDetailShell>
      <div className={PAGE_SCROLL}>

        {/* ─── Hero header — matches WorkspacePageHeader cadence ─── */}
        <header className="shrink-0 antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
          <div className={cn('mx-auto w-full px-7 pb-0 pt-7', WORKSPACE_CONTENT_MAX)}>

            {/* Back breadcrumb */}
            <Link
              href={backHref}
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[color:var(--t3)] transition-colors duration-150 hover:text-[color:var(--t2)]"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              {backLabel}
            </Link>

            {/* Title + actions */}
            <div className="mt-5 flex items-start justify-between gap-6 pb-4">
              <div className="min-w-0 flex-1">
                {/* Eyebrow — mirrors workspace role label */}
                <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
                  {isNewHire ? 'Sales ramp program' : 'Training program'}
                </p>

                {/* Title */}
                <h1 className="mb-2 text-[30px] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                  {data.title}
                </h1>

                {/* Description */}
                {displayDescription ? (
                  <p className="mb-3 max-w-2xl text-[13px] font-normal leading-snug tracking-[-0.01em] text-[color:var(--t2)]">
                    {displayDescription}
                  </p>
                ) : null}

                {/* Meta row: stats + status badge */}
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  <StatChip icon={<BookOpen className="size-3.5" />} label={`${sortedMods.length} modules`} />
                  <StatChip icon={<FileText className="size-3.5" />} label={`${totalLessons} lessons`} />
                  <StatChip icon={<Clock className="size-3.5" />} label={formatCourseDuration(totalMinutes)} />
                  {aud && <StatChip icon={<Users className="size-3.5" />} label={aud} />}
                  <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide', pill.className)}>
                    <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
                    {pill.label}
                  </span>
                </div>
              </div>

              {!isRep ? (
                <div className="flex shrink-0 items-center gap-2 pt-1">
                  <Link
                    href={hatchEdit}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] px-3.5 text-[13px] font-medium text-[color:var(--t1)] transition-colors duration-150 hover:bg-[color:var(--s3)]"
                  >
                    <Pencil className="size-3.5" aria-hidden="true" />
                    Edit
                  </Link>
                  <button
                    type="button"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3.5 text-[13px] font-semibold text-white transition-opacity duration-150 hover:opacity-90"
                    onClick={() => setEnrollOpen(true)}
                  >
                    <UserPlus className="size-4" aria-hidden="true" />
                    Assign
                  </button>
                </div>
              ) : null}
            </div>

            {/* Warnings */}
            {!isRep && (emptyLessonModules > 0 || staleCount > 0) && (
              <div className="mb-5 flex flex-wrap gap-2">
                {emptyLessonModules > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--bb)] bg-[color:var(--bt)] px-3 py-1.5 text-[12px] font-medium text-[color:var(--blue)]">
                    <BookOpen className="size-3.5" aria-hidden="true" />
                    {emptyLessonModules} {emptyLessonModules === 1 ? 'module' : 'modules'} without lessons
                  </span>
                )}
                {staleCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--ab)] bg-[color:var(--at)] px-3 py-1.5 text-[12px] font-medium text-[color:var(--a)]">
                    <AlertTriangle className="size-3.5" aria-hidden="true" />
                    {staleCount} stale {staleCount === 1 ? 'module' : 'modules'}
                  </span>
                )}
              </div>
            )}

            {/* Tab bar */}
            <div className="flex border-b border-[color:var(--line)]">
              {(['curriculum', 'about'] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={cn(
                    '-mb-px border-b-2 px-5 pb-2.5 pt-1 text-[13px] font-semibold capitalize transition-colors duration-150',
                    tab === id
                      ? 'border-[color:var(--blue)] text-[color:var(--blue)]'
                      : 'border-transparent text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                  )}
                >
                  {id === 'curriculum' ? 'Curriculum' : 'About'}
                </button>
              ))}
            </div>
          </div>
        </header>

        {/* ─── Tab content ─── */}
        <div className={cn('mx-auto w-full px-7 pb-8 pt-3', WORKSPACE_CONTENT_MAX)}>{tabContent}</div>

        {!isRep && enrollOpen && (
          <HatchCourseEnrollModal
            courseId={courseId}
            courseTitle={data.title}
            onClose={() => setEnrollOpen(false)}
            onEnrolled={() => window.dispatchEvent(new CustomEvent('hatch-enrollments-changed'))}
          />
        )}
      </div>
    </CourseDetailShell>
  )
}
