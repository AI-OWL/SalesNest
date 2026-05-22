'use client'

import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Lock,
  Play,
  UserPlus,
} from 'lucide-react'
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell'
import { PageHeader } from '@/components/ui/PageHeader'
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
import { authFetch } from '@/lib/api/authFetch'
import {
  fetchLibraryCourseDetailBundle,
  LIBRARY_COURSE_DETAIL_GC_MS,
  LIBRARY_COURSE_DETAIL_STALE_MS,
  libraryCourseDetailQueryKey,
  type LibraryCourseDetailData,
  type LibraryCourseDetailQueryMode,
} from '@/lib/library/fetchLibraryCourseDetail'
import { libraryModuleEditorHref } from '@/lib/library/moduleEditorHref'
import { HatchCourseEnrollModal } from '@/components/library/HatchCourseEnrollModal'
import { useAuthStore } from '@/store/authStore'
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens'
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

const btnPrimary =
  'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-[var(--r-lg)] bg-[color:var(--blue)] px-4 text-[13px] font-semibold text-white shadow-[0_1px_0_rgba(255,255,255,0.14)_inset] transition-colors hover:bg-[color:var(--blue-h)]'
const btnSecondary =
  'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-[var(--r-lg)] border border-[color:rgba(255,255,255,0.14)] bg-[color:var(--s3)] px-4 text-[13px] font-medium text-[color:var(--t1)] transition-colors hover:border-[color:rgba(255,255,255,0.22)] hover:bg-[color:var(--s4)]'

type CourseDetailQueryResult = {
  payload: HatchCourseDetailPayload
  progress: ProgressOverview | null
}

async function fetchCourseDetailForQuery(
  courseId: string,
  mode: LibraryCourseDetailQueryMode,
): Promise<CourseDetailQueryResult> {
  if (mode === 'rep') {
    const bundle = await fetchLibraryCourseDetailBundle(courseId, {
      loadProgress: true,
      repView: true,
    })
    return {
      payload: courseToPayload(bundle.course),
      progress: bundle.progress,
    }
  }
  const res = await authFetch<HatchCourseDetailPayload>(
    `/api/library/courses/${encodeURIComponent(courseId)}`,
  )
  if (res.error || !res.data) {
    throw new Error(res.error || 'Could not load course')
  }
  return { payload: res.data, progress: null }
}

export function LibraryCourseDetailClient({ courseId }: { courseId: string }) {
  const queryClient = useQueryClient()
  const isRep = useAuthStore((s) => s.role) === 'salesrep'
  const queryMode: LibraryCourseDetailQueryMode = isRep ? 'rep' : 'admin'
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set())
  const [enrollOpen, setEnrollOpen] = useState(false)

  const backHref = isRep ? REP_HOME_PROGRAMS_PATH : '/library?tab=courses'
  const backLabel = isRep ? 'Back to courses' : 'Back to library'

  const detailQuery = useQuery({
    queryKey: libraryCourseDetailQueryKey(courseId, queryMode),
    queryFn: () => fetchCourseDetailForQuery(courseId, queryMode),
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
        queryKey: libraryCourseDetailQueryKey(courseId, queryMode),
      })
    }
    window.addEventListener('hatch-enrollments-changed', invalidate)
    return () => window.removeEventListener('hatch-enrollments-changed', invalidate)
  }, [courseId, queryClient, queryMode])

  const sortedMods = useMemo(() => {
    const mods = data?.modules ?? []
    return [...mods].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
  }, [data?.modules])

  const progressModules = useMemo(() => progress?.modules ?? [], [progress?.modules])
  const startModule = useMemo(
    () => (isRep ? pickRepStartModule(progressModules) : null),
    [isRep, progressModules],
  )
  const startHref = useMemo(() => {
    if (!isRep || sortedMods.length === 0) return null
    if (startModule) {
      return `/hatch/learn/modules/${encodeURIComponent(startModule.id)}`
    }
    const firstUnlocked = sortedMods.find((m) => !progressByModuleId.get(m.id)?.is_locked)
    if (!firstUnlocked) return null
    return `/hatch/learn/modules/${encodeURIComponent(firstUnlocked.id)}`
  }, [isRep, sortedMods, startModule, progressByModuleId])
  const startLabel = repStartButtonLabel(progress, startModule)
  const activeModuleId = startModule?.id ?? null
  const totalModules = progress?.total_modules ?? sortedMods.length

  const totalBlocks = useMemo(
    () => sortedMods.reduce((n, m) => n + (m.content_blocks?.length ?? 0), 0),
    [sortedMods],
  )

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

  const hatchEdit = `/hatch/admin/course/edit?courseId=${encodeURIComponent(courseId)}`
  const staleCount =
    data?.stale_module_count ??
    sortedMods.filter((m) => m.status === 'draft' && m.dna_stale).length
  const showStaleBanner = !isRep && staleCount > 0

  const headerDescription = useMemo(() => {
    const fromCourse = data?.description?.trim()
    if (fromCourse) return fromCourse
    if (isRep) {
      return 'Work through modules in order to complete this program.'
    }
    return 'Review structure and lessons, assign people, or open Hatch to edit content.'
  }, [data?.description, isRep])

  if (loading) {
    const loadingUi = (
      <RouteMorphLoading label="Loading course details" variant="embedded" />
    )
    if (isRep) {
      return (
        <HatchLearnDashboardShell innerClassName="!px-10 pb-16">
          {loadingUi}
        </HatchLearnDashboardShell>
      )
    }
    return (
      <div className="flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]">
        {loadingUi}
      </div>
    )
  }

  if (err || !data) {
    const errBody = (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-4 px-7 py-16 text-center">
        <p className="text-[15px] font-medium text-[color:var(--t1)]">{err ?? 'Course not found'}</p>
        <Link href={backHref} className={REP_HOME_NAV_LINK_GHOST}>
          ← {backLabel}
        </Link>
      </div>
    )
    if (isRep) {
      return <HatchLearnDashboardShell innerClassName="!px-10 pb-16">{errBody}</HatchLearnDashboardShell>
    }
    return <div className="flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]">{errBody}</div>
  }

  const curriculumBody = (
    <>
      {sortedMods.length === 0 ? (
        <div
          className={cn(
            'rounded-xl border border-dashed border-[color:var(--line2)] px-5 py-10 text-center',
            isRep ? 'bg-[color:var(--s3)]' : 'rounded-[12px] bg-[color:var(--s2)]',
          )}
        >
          <p className="text-[15px] font-semibold text-[color:var(--t1)]">
            {isRep ? 'No modules yet' : 'No courses yet'}
          </p>
          <p className={cn('mx-auto mt-2 max-w-[40ch] leading-relaxed', isRep ? 'text-[13px]' : 'text-[14px]', REP_HOME_MUTED_TEXT)}>
            {isRep
              ? 'Modules for this program are not available on your path yet. Check back soon or contact your admin.'
              : 'Add courses in the Hatch program editor. When you return here, the outline updates automatically.'}
          </p>
          {!isRep ? (
            <Link
              href={hatchEdit}
              className="mt-5 inline-flex text-[13px] font-semibold text-[color:var(--blue)] hover:underline"
            >
              Open Hatch editor →
            </Link>
          ) : null}
        </div>
      ) : (
        <ul className={cn('flex flex-col', isRep ? 'gap-3' : 'gap-2')}>
          {sortedMods.map((mod, modIndex) => {
            const open = openIds.has(mod.id)
            const blocks = [...(mod.content_blocks ?? [])].sort((a, b) => a.order_index - b.order_index)
            const prog = progressByModuleId.get(mod.id)
            const learnHref = `/hatch/learn/modules/${encodeURIComponent(mod.id)}`
            const repLocked = isRep && Boolean(prog?.is_locked)
            const moduleMeta = isRep
              ? `${blocks.length} lesson${blocks.length === 1 ? '' : 's'} · ${repProgressLabel(prog?.progress_status)}`
              : `${blocks.length} lesson${blocks.length === 1 ? '' : 's'} · ${mod.status}`
            const artIdx = Math.min((mod.order_index ?? modIndex + 1) - 1, MODULE_METAS.length - 1)
            const artStatus = repModuleArtStatus(mod.id, prog, activeModuleId)
            const meta = MODULE_METAS[artIdx]

            return (
              <li
                key={mod.id}
                className={cn(
                  'overflow-hidden',
                  isRep
                    ? cn(
                        'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)]',
                        'shadow-[0_2px_10px_rgba(0,0,0,0.18)] transition-[border-color,box-shadow] duration-200',
                        artStatus === 'active' && 'ring-1 ring-[color:var(--bb)]',
                      )
                    : 'rounded-[var(--r-lg)] border border-[color:rgba(255,255,255,0.10)] bg-[color:var(--s3)]',
                )}
              >
                <div
                  className={cn(
                    isRep
                      ? 'flex items-center gap-3 px-4 py-3.5 sm:gap-4'
                      : 'grid grid-cols-[auto_1fr_auto] items-center gap-2 px-3 py-3 sm:gap-3 sm:px-4',
                  )}
                >
                  {isRep ? (
                    <div
                      className="relative h-14 w-[4.75rem] shrink-0 overflow-hidden rounded-lg border border-[color:var(--line2)]"
                      style={moduleArtBgStyle(artStatus)}
                      aria-hidden
                    >
                      <div className="absolute inset-0 flex items-center justify-center p-1">
                        <ModuleArt artId={meta.artId} status={artStatus} />
                      </div>
                    </div>
                  ) : null}
                  <button
                    type="button"
                    className={cn(
                      'flex shrink-0 items-center justify-center rounded-lg text-[color:var(--t2)] transition-colors',
                      'hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
                      isRep ? 'size-8' : 'size-9 rounded-[var(--r-md)] hover:bg-[color:var(--s4)]',
                    )}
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
                    {isRep ? (
                      <span className="mb-1 font-mono text-[10px] font-semibold tabular-nums tracking-widest text-[color:var(--t2)]">
                        {String(mod.order_index ?? modIndex + 1).padStart(2, '0')}
                      </span>
                    ) : null}
                    <span className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          'font-semibold leading-snug text-[color:var(--t1)]',
                          isRep ? 'text-[15px] tracking-[-0.02em]' : 'text-[15px]',
                        )}
                      >
                        {mod.title}
                      </span>
                      {isRep && artStatus === 'completed' ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[color:var(--s2)]/90 px-2 py-0.5 text-[10px] font-semibold text-[color:var(--blue)]">
                          <CheckCircle2 className="h-3 w-3" strokeWidth={2.5} aria-hidden />
                          Done
                        </span>
                      ) : isRep && artStatus === 'active' ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[color:var(--s2)]/90 px-2 py-0.5 text-[10px] font-semibold text-[color:var(--blue)]">
                          <span className="size-1.5 rounded-full bg-[color:var(--blue)]" aria-hidden />
                          Active
                        </span>
                      ) : null}
                      {!isRep && mod.status === 'draft' && mod.dna_stale ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[color:color-mix(in_oklab,var(--a)_14%,var(--s4))] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--a)]">
                          <AlertTriangle className="size-2.5" aria-hidden />
                          DNA stale
                        </span>
                      ) : null}
                    </span>
                    <span className={cn('mt-0.5 block', isRep ? 'text-[13px]' : 'text-[12px]', REP_HOME_MUTED_TEXT)}>
                      {moduleMeta}
                    </span>
                    {isRep && meta.role ? (
                      <span className={cn('mt-1 line-clamp-2 text-[13px] leading-snug', REP_HOME_MUTED_TEXT)}>
                        {meta.role}
                      </span>
                    ) : null}
                  </button>
                  {isRep ? (
                    repLocked ? (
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
                    )
                  ) : (
                    <Link
                      href={libraryModuleEditorHref(mod.id, courseId)}
                      className="shrink-0 rounded-[var(--r-md)] px-2.5 py-1.5 text-[12px] font-semibold text-[color:var(--blue)] transition-colors hover:bg-[color:var(--bt)]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      Edit
                    </Link>
                  )}
                </div>
                {open ? (
                  <div
                    id={`module-panel-${mod.id}`}
                    className={cn(
                      'border-t border-[color:var(--line2)] px-3 py-2 sm:px-4',
                      isRep ? 'bg-[color:var(--s3)]' : 'bg-[color:var(--s2)] px-2 sm:px-3',
                    )}
                  >
                    {blocks.length === 0 ? (
                      <p className="rounded-[var(--r-md)] px-3 py-4 text-center text-[13px] leading-relaxed text-[color:var(--t2)]">
                        {isRep
                          ? 'No lessons in this module yet.'
                          : 'No lessons in this course yet. Open Hatch to add blocks.'}
                      </p>
                    ) : (
                      <ul className="space-y-0.5">
                        {blocks.map((b) => (
                          <li
                            key={b.id}
                            className={cn(
                              'flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors',
                              isRep ? 'hover:bg-[color:var(--s2)]' : 'rounded-[var(--r-md)] hover:bg-[color:var(--s3)]',
                            )}
                          >
                            <span
                              className={cn(
                                'w-16 shrink-0 font-semibold uppercase tracking-wide',
                                isRep ? 'text-[12px]' : 'text-[11px]',
                                REP_HOME_MUTED_TEXT,
                              )}
                            >
                              {blockIconLabel(b.block_type)}
                            </span>
                            <span className="min-w-0 flex-1 text-[14px] text-[color:var(--t1)]">
                              {blockDisplayTitle(b)}
                            </span>
                            {isRep ? (
                              repLocked ? null : (
                                <Link href={learnHref} className={cn(repModuleBtn, 'h-7 px-2.5')}>
                                  Open
                                </Link>
                              )
                            ) : (
                              <Link
                                href={libraryModuleEditorHref(mod.id, courseId)}
                                className="shrink-0 text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
                              >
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

  if (isRep) {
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

          <section className="space-y-4" aria-labelledby="course-content-heading">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 id="course-content-heading" className={REP_HOME_SECTION_TITLE}>
                  Course content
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
      </HatchLearnDashboardShell>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-[color:var(--bg)]">
      <div className={cn('border-b border-[color:rgba(255,255,255,0.08)] bg-[color:var(--s1)]', WORKSPACE_CONTENT_MAX, 'mx-auto w-full')}>
        <PageHeader
          layout="stacked"
          className="border-0 bg-transparent"
          relaxedTitleSpacing
          overline="Course"
          title={data.title || 'Untitled course'}
          description={headerDescription}
          backHref={backHref}
          backLabel={backLabel}
          actions={
            <>
              <button type="button" className={btnPrimary} onClick={() => setEnrollOpen(true)}>
                <UserPlus className="size-4 shrink-0" aria-hidden />
                Assign learners
              </button>
              <Link href="/hatch/admin/invite" className={btnSecondary}>
                Email invites
              </Link>
              <Link href={hatchEdit} className={btnSecondary}>
                <ExternalLink className="size-4 shrink-0 opacity-80" aria-hidden />
                Edit in Hatch
              </Link>
            </>
          }
        />
      </div>

      <div className={cn('mx-auto w-full flex-1 px-5 py-8 sm:px-8', WORKSPACE_CONTENT_MAX)}>
        {showStaleBanner ? (
          <div className="mb-6 flex gap-3 rounded-xl border border-[color:color-mix(in_oklab,var(--a)_28%,rgba(255,255,255,0.12))] bg-[color:color-mix(in_oklab,var(--a)_10%,var(--s2))] px-4 py-3.5 sm:px-5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[color:var(--a)]" aria-hidden />
            <div className="min-w-0 text-[13px] leading-relaxed text-[color:var(--t2)]">
              <p className="font-semibold text-[color:var(--t1)]">
                {staleCount} draft module{staleCount === 1 ? '' : 's'} need regeneration
              </p>
              <p className="mt-1">
                Company DNA was refreshed from CRM. Regenerate content in{' '}
                <Link href={hatchEdit} className="font-medium text-[color:var(--blue)] hover:underline">
                  Hatch
                </Link>{' '}
                so drills use the latest objections and buyer context.
              </p>
            </div>
          </div>
        ) : null}

        <section
          className="overflow-hidden rounded-[var(--r-xl)] border border-[color:rgba(255,255,255,0.12)] bg-[color:var(--s2)] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
          aria-labelledby="course-content-heading"
        >
          <div className="flex flex-col gap-4 border-b border-[color:rgba(255,255,255,0.10)] bg-[color:var(--s3)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h2 id="course-content-heading" className="text-[16px] font-semibold text-[color:var(--t1)]">
                Course content
              </h2>
              <p className="mt-1 text-[13px] text-[color:var(--t1)]/70">
                {sortedMods.length} module{sortedMods.length === 1 ? '' : 's'} · {totalBlocks} lesson
                {totalBlocks === 1 ? '' : 's'}
                {data.updated_at ? ` · Updated ${new Date(data.updated_at).toLocaleDateString()}` : ''}
              </p>
            </div>
            {sortedMods.length > 0 ? (
              <button
                type="button"
                className="self-start rounded-[var(--r-lg)] px-3 py-2 text-left text-[13px] font-semibold text-[color:var(--blue)] transition-colors hover:bg-[color:var(--bt)] sm:self-auto"
                onClick={() => (allOpen ? collapseAll() : expandAll())}
              >
                {allOpen ? 'Collapse all' : 'Expand all courses'}
              </button>
            ) : null}
          </div>

          <div className="p-3 sm:p-4">{curriculumBody}</div>
        </section>
      </div>

      {enrollOpen ? (
        <HatchCourseEnrollModal
          courseId={courseId}
          courseTitle={data.title || 'Untitled course'}
          onClose={() => setEnrollOpen(false)}
          onEnrolled={() => {
            window.dispatchEvent(new CustomEvent('hatch-enrollments-changed'))
          }}
        />
      ) : null}
    </div>
  )
}
