'use client'

import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Lock,
  Play,
} from 'lucide-react'
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell'
import { LibraryCourseAboutTab } from '@/components/library/LibraryCourseAboutTab'
import { RouteMorphLoading } from '@/components/ui/route-morph-loading'
import type { ModuleSummary, ProgressOverview } from '@/features/hatch-learning/api'
import { REP_HOME_PROGRAMS_PATH } from '@/features/home/repHomeProgramsConstants'
import { MODULE_METAS, ModuleArt, moduleArtBgStyle } from '@/features/home/SalesRepHomeDashboard'
import {
  REP_HOME_HEADER_EYEBROW,
  REP_HOME_HEADER_SUBTITLE,
  REP_HOME_HEADER_TITLE,
  REP_HOME_MUTED_TEXT,
  REP_HOME_NAV_LINK,
  REP_HOME_NAV_LINK_GHOST,
  REP_HOME_PAGE_COLUMN,
  REP_HOME_PRIMARY_BTN,
  REP_HOME_SECTION_DESC,
  REP_HOME_SECTION_TITLE,
  REP_HOME_STAT_CHIP,
} from '@/features/home/repHomePageChrome'
import { pickResumeModule } from '@/features/home/repHomeResumeUtils'
import { deriveCourseIncludes, countLessons } from '@/lib/library/courseDetailDerivations'
import {
  fetchLibraryCourseDetailBundle,
  LIBRARY_COURSE_DETAIL_GC_MS,
  LIBRARY_COURSE_DETAIL_STALE_MS,
  libraryCourseDetailQueryKey,
  type LibraryCourseDetailData,
} from '@/lib/library/fetchLibraryCourseDetail'
import { cn } from '@/lib/utils'

type HatchBlock = {
  id: string
  module_id: string
  block_type: string
  order_index: number
  title?: string | null
  content: unknown
}

type HatchModuleDetail = {
  id: string
  title: string
  description?: string | null
  order_index: number
  status: string
  content_blocks: HatchBlock[]
  dna_stale?: boolean
  built_from_dna_at?: string | null
}

type HatchCourseDetailPayload = {
  id: string
  title: string
  description?: string | null
  status: string
  library_audience?: string | null
  modules: HatchModuleDetail[]
  updated_at?: string
  dna_stale?: boolean
  stale_module_count?: number
}

function courseToPayload(course: LibraryCourseDetailData): HatchCourseDetailPayload {
  return {
    id: course.id,
    title: course.title,
    description: course.description,
    status: course.status,
    library_audience: course.library_audience,
    updated_at: course.updated_at,
    stale_module_count: course.stale_module_count,
    modules: course.modules.map((m) => ({
      id: m.id,
      title: m.title,
      description: m.description,
      order_index: m.order_index,
      status: m.status,
      dna_stale: m.dna_stale,
      content_blocks: m.content_blocks.map((b) => ({
        id: b.id,
        module_id: m.id,
        block_type: b.block_type,
        order_index: b.order_index,
        title: b.title,
        content: b.content ?? null,
      })),
    })),
  }
}

function blockDisplayTitle(b: HatchBlock): string {
  const t = typeof b.title === 'string' ? b.title.trim() : ''
  if (t) return t
  if (b.content && typeof b.content === 'object' && b.content !== null) {
    const o = b.content as Record<string, unknown>
    const ct = o.title
    if (typeof ct === 'string' && ct.trim()) return ct.trim()
    const headline = o.headline
    if (typeof headline === 'string' && headline.trim()) return headline.trim()
  }
  return humanizeBlockType(b.block_type)
}

function humanizeBlockType(raw: string): string {
  const s = String(raw || 'block').replace(/_/g, ' ')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function blockIconLabel(blockType: string): string {
  const t = blockType.toLowerCase()
  if (t.includes('video') || t.includes('playback')) return 'Video'
  if (t.includes('read') || t.includes('article') || t.includes('text')) return 'Reading'
  if (t.includes('quiz') || t.includes('assessment')) return 'Quiz'
  if (t.includes('voice') || t.includes('drill')) return 'Practice'
  return 'Lesson'
}

function repProgressLabel(status: string | undefined): string {
  const s = (status ?? '').toLowerCase()
  if (s === 'completed') return 'Completed'
  if (s === 'in_progress') return 'In progress'
  return 'Not started'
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

const repModuleBtn = cn(REP_HOME_PRIMARY_BTN, 'h-8 shrink-0 px-3.5 text-[12px]')

const repOutlineToggleBtn = cn(
  'self-start rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5',
  'text-[12px] font-semibold text-[color:var(--blue)] transition-colors',
  'hover:border-[color:var(--bb)] hover:bg-[color:var(--s3)]',
)

function repModuleArtStatus(
  modId: string,
  prog: ModuleSummary | undefined,
  activeModuleId: string | null,
): 'completed' | 'active' | 'next' | 'locked' {
  if (prog?.progress_status === 'completed') return 'completed'
  if (prog?.is_locked) return 'locked'
  if (modId === activeModuleId) return 'active'
  if (!prog?.is_locked) return 'next'
  return 'locked'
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

function audienceLabel(tag: string | null | undefined): string | null {
  if (!tag) return null
  const map: Record<string, string> = {
    new_hire: 'New hires',
    experienced: 'Experienced reps',
    existing: 'Existing reps',
    manager: 'Managers',
    all_reps: 'All reps',
    mixed: 'Mixed audience',
  }
  return map[tag] ?? tag.replace(/_/g, ' ')
}

/** Sales rep library course detail — program path, progress, Start/Resume. */
export function LibraryCourseDetailRepClient({ courseId }: { courseId: string }) {
  const queryClient = useQueryClient()
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set())

  const backHref = REP_HOME_PROGRAMS_PATH
  const backLabel = 'Back to courses'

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

  const progressByModuleId = useMemo(
    () => new Map((progress?.modules ?? []).map((m) => [String(m.id), m] as const)),
    [progress?.modules],
  )

  const firstModuleId = data?.modules?.[0]?.id

  useEffect(() => {
    if (firstModuleId) setOpenIds(new Set([firstModuleId]))
  }, [courseId, firstModuleId])

  useEffect(() => {
    const invalidate = () => {
      void queryClient.invalidateQueries({
        queryKey: libraryCourseDetailQueryKey(courseId, REP_QUERY_MODE),
      })
    }
    window.addEventListener('hatch-enrollments-changed', invalidate)
    return () => window.removeEventListener('hatch-enrollments-changed', invalidate)
  }, [courseId, queryClient])

  const sortedMods = useMemo(() => {
    const mods = data?.modules ?? []
    return [...mods].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
  }, [data?.modules])

  const progressModules = useMemo(() => progress?.modules ?? [], [progress?.modules])
  const startModule = useMemo(
    () => pickRepStartModule(progressModules),
    [progressModules],
  )
  const startHref = useMemo(() => {
    if (sortedMods.length === 0) return null
    if (startModule) {
      return `/hatch/learn/modules/${encodeURIComponent(startModule.id)}`
    }
    const firstUnlocked = sortedMods.find((m) => !progressByModuleId.get(m.id)?.is_locked)
    if (!firstUnlocked) return null
    return `/hatch/learn/modules/${encodeURIComponent(firstUnlocked.id)}`
  }, [sortedMods, startModule, progressByModuleId])
  const startLabel = repStartButtonLabel(progress, startModule)
  const activeModuleId = startModule?.id ?? null
  const totalModules = progress?.total_modules ?? sortedMods.length

  const totalBlocks = useMemo(
    () => sortedMods.reduce((n, m) => n + (m.content_blocks?.length ?? 0), 0),
    [sortedMods],
  )
  const totalLessons = useMemo(() => countLessons(sortedMods), [sortedMods])
  const includes = useMemo(() => deriveCourseIncludes(sortedMods), [sortedMods])
  const isNewHire = data?.library_audience === 'new_hire'
  const aud = audienceLabel(data?.library_audience)

  const allOpen = sortedMods.length > 0 && sortedMods.every((m) => openIds.has(m.id))

  const toggle = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const expandAll = () => {
    setOpenIds(new Set(sortedMods.map((m) => m.id)))
  }

  const collapseAll = () => setOpenIds(new Set())

  const headerDescription = useMemo(() => {
    const fromCourse = data?.description?.trim()
    if (fromCourse) return fromCourse
    return 'Work through modules in order to complete this program.'
  }, [data?.description])

  if (loading) {
    return (
      <HatchLearnDashboardShell innerClassName="!px-10 pb-16">
        <RouteMorphLoading label="Loading course details" variant="embedded" />
      </HatchLearnDashboardShell>
    )
  }

  if (err || !data) {
    const errLine =
      err && err !== 'Not Found' && err !== 'Not found'
        ? err
        : 'This course is missing or you may not have access.'
    return (
      <HatchLearnDashboardShell innerClassName="!px-10 pb-16">
        <div className="flex min-h-[40vh] flex-col items-center justify-center gap-4 px-7 py-16 text-center">
          <p className="text-[15px] font-semibold text-[color:var(--t1)]">We couldn’t open this course</p>
          <p className="max-w-md text-[14px] leading-relaxed text-[color:var(--t2)]">{errLine}</p>
          <Link href={backHref} className={REP_HOME_NAV_LINK_GHOST}>
            ← {backLabel}
          </Link>
        </div>
      </HatchLearnDashboardShell>
    )
  }

  const curriculumBody = (
    <>
      {sortedMods.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s3)] px-5 py-10 text-center">
          <p className="text-[15px] font-semibold text-[color:var(--t1)]">No modules yet</p>
          <p className={cn('mx-auto mt-2 max-w-[40ch] text-[13px] leading-relaxed', REP_HOME_MUTED_TEXT)}>
            Modules for this program are not available on your path yet. Check back soon or contact your admin.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {sortedMods.map((mod, modIndex) => {
            const open = openIds.has(mod.id)
            const blocks = [...(mod.content_blocks ?? [])].sort((a, b) => a.order_index - b.order_index)
            const prog = progressByModuleId.get(mod.id)
            const learnHref = `/hatch/learn/modules/${encodeURIComponent(mod.id)}`
            const repLocked = Boolean(prog?.is_locked)
            const moduleMeta = `${blocks.length} lesson${blocks.length === 1 ? '' : 's'} · ${repProgressLabel(prog?.progress_status)}`
            const artIdx = Math.min((mod.order_index ?? modIndex + 1) - 1, MODULE_METAS.length - 1)
            const artStatus = repModuleArtStatus(mod.id, prog, activeModuleId)
            const meta = MODULE_METAS[artIdx]

            return (
              <li
                key={mod.id}
                className={cn(
                  'overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)]',
                  'shadow-[0_2px_10px_rgba(0,0,0,0.18)] transition-[border-color,box-shadow] duration-200',
                  artStatus === 'active' && 'ring-1 ring-[color:var(--bb)]',
                )}
              >
                <div className="flex items-center gap-3 px-4 py-3.5 sm:gap-4">
                  <div
                    className="relative h-14 w-[4.75rem] shrink-0 overflow-hidden rounded-lg border border-[color:var(--line2)]"
                    style={moduleArtBgStyle(artStatus)}
                    aria-hidden
                  >
                    <div className="absolute inset-0 flex items-center justify-center p-1">
                      <ModuleArt artId={meta.artId} status={artStatus} />
                    </div>
                  </div>
                  <button
                    type="button"
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
                    onClick={() => toggle(mod.id)}
                    aria-expanded={open}
                    aria-controls={`module-panel-${mod.id}`}
                    aria-label={open ? `Collapse ${mod.title}` : `Expand ${mod.title}`}
                  >
                    {open ? (
                      <ChevronDown className="size-4" aria-hidden />
                    ) : (
                      <ChevronRight className="size-4" aria-hidden />
                    )}
                  </button>
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left"
                    onClick={() => toggle(mod.id)}
                    aria-expanded={open}
                  >
                    <span className="mb-1 font-mono text-[10px] font-semibold tabular-nums tracking-widest text-[color:var(--t2)]">
                      {String(mod.order_index ?? modIndex + 1).padStart(2, '0')}
                    </span>
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)]">
                        {mod.title}
                      </span>
                      {artStatus === 'completed' ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[color:var(--s2)]/90 px-2 py-0.5 text-[10px] font-semibold text-[color:var(--blue)]">
                          <CheckCircle2 className="h-3 w-3" strokeWidth={2.5} aria-hidden />
                          Done
                        </span>
                      ) : artStatus === 'active' ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[color:var(--s2)]/90 px-2 py-0.5 text-[10px] font-semibold text-[color:var(--blue)]">
                          <span className="size-1.5 rounded-full bg-[color:var(--blue)]" aria-hidden />
                          Active
                        </span>
                      ) : null}
                    </span>
                    <span className={cn('mt-0.5 block text-[13px]', REP_HOME_MUTED_TEXT)}>{moduleMeta}</span>
                    {meta.role ? (
                      <span className={cn('mt-1 line-clamp-2 text-[13px] leading-snug', REP_HOME_MUTED_TEXT)}>
                        {meta.role}
                      </span>
                    ) : null}
                  </button>
                  {repLocked ? (
                    <span
                      className={cn(
                        repModuleBtn,
                        'cursor-not-allowed opacity-50 hover:bg-[color:var(--blue)]',
                      )}
                    >
                      <Lock className="size-3 shrink-0" aria-hidden />
                      Locked
                    </span>
                  ) : (
                    <Link
                      href={learnHref}
                      className={repModuleBtn}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {prog?.progress_status === 'completed'
                        ? 'Review'
                        : prog?.progress_status === 'in_progress'
                          ? 'Resume'
                          : 'Start'}
                    </Link>
                  )}
                </div>
                {open ? (
                  <div
                    id={`module-panel-${mod.id}`}
                    className="border-t border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-2 sm:px-4"
                  >
                    {blocks.length === 0 ? (
                      <p className="rounded-[var(--r-md)] px-3 py-4 text-center text-[13px] leading-relaxed text-[color:var(--t2)]">
                        No lessons in this module yet.
                      </p>
                    ) : (
                      <ul className="space-y-0.5">
                        {blocks.map((b) => (
                          <li
                            key={b.id}
                            className="flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-[color:var(--s2)]"
                          >
                            <span
                              className={cn(
                                'w-16 shrink-0 text-[12px] font-semibold uppercase tracking-wide',
                                REP_HOME_MUTED_TEXT,
                              )}
                            >
                              {blockIconLabel(b.block_type)}
                            </span>
                            <span className="min-w-0 flex-1 text-[14px] text-[color:var(--t1)]">
                              {blockDisplayTitle(b)}
                            </span>
                            {repLocked ? null : (
                              <Link href={learnHref} className={cn(repModuleBtn, 'h-7 px-2.5')}>
                                Open
                              </Link>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
    </>
  )

  const updatedLabel = data.updated_at
    ? new Date(data.updated_at).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : null

  return (
    <HatchLearnDashboardShell innerClassName="!px-10 pb-16">
      <div className={REP_HOME_PAGE_COLUMN}>
        <Link href={backHref} className={cn(REP_HOME_NAV_LINK, 'w-fit')}>
          <ArrowLeft className="size-3.5 shrink-0 opacity-80" aria-hidden />
          {backLabel}
        </Link>

        <header className="space-y-4 border-b border-[color:var(--line2)] pb-7">
          <div className="min-w-0 space-y-2">
            <p className={REP_HOME_HEADER_EYEBROW}>Training program</p>
            <h1 className={REP_HOME_HEADER_TITLE}>{data.title || 'Untitled course'}</h1>
            <p className={REP_HOME_HEADER_SUBTITLE}>{headerDescription}</p>
            {updatedLabel ? (
              <p className="text-[12px] font-medium text-[color:var(--t2)]">Updated {updatedLabel}</p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className={REP_HOME_STAT_CHIP}>
              <span className="text-[12px] font-semibold tabular-nums text-[color:var(--t1)]">
                {totalModules}
              </span>
              <span className={cn('text-[10px] font-medium', REP_HOME_MUTED_TEXT)}>modules</span>
            </span>
            <span className={REP_HOME_STAT_CHIP}>
              <span className="text-[12px] font-semibold tabular-nums text-[color:var(--t1)]">
                {totalBlocks}
              </span>
              <span className={cn('text-[10px] font-medium', REP_HOME_MUTED_TEXT)}>lessons</span>
            </span>
            {startHref ? (
              <Link href={startHref} className={cn(REP_HOME_PRIMARY_BTN, 'h-9 px-5')}>
                <Play className="size-4 shrink-0" aria-hidden />
                {startLabel}
              </Link>
            ) : null}
          </div>
        </header>

        <div className="space-y-10">
          <LibraryCourseAboutTab
            description={headerDescription}
            updatedAt={data.updated_at}
            audienceLabel={aud}
            isNewHire={isNewHire}
            statusLabel=""
            statusClassName=""
            modules={sortedMods}
            totalLessons={totalLessons}
            includes={includes}
            isRep
            progress={progress}
            progressModules={progressModules}
            progressLoading={loading}
            inPanel
          />

          <section className="space-y-4" aria-labelledby="course-content-heading">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 id="course-content-heading" className={REP_HOME_SECTION_TITLE}>
                  Curriculum
                </h2>
                <p className={REP_HOME_SECTION_DESC}>
                  {sortedMods.length} module{sortedMods.length === 1 ? '' : 's'} · {totalBlocks} lesson
                  {totalBlocks === 1 ? '' : 's'}
                </p>
              </div>
              {sortedMods.length > 0 ? (
                <button
                  type="button"
                  className={cn(repOutlineToggleBtn, 'sm:self-auto')}
                  onClick={() => (allOpen ? collapseAll() : expandAll())}
                >
                  {allOpen ? 'Collapse all' : 'Expand all modules'}
                </button>
              ) : null}
            </div>
            {curriculumBody}
          </section>
        </div>
      </div>
    </HatchLearnDashboardShell>
  )
}
