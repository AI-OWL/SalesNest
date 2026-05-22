'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Home,
  Lock,
  Play,
  UserPlus,
} from 'lucide-react'
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell'
import { ENTERPRISE_SURFACE_PANEL, ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome'
import { PageHeader } from '@/components/ui/PageHeader'
import { RouteMorphLoading } from '@/components/ui/route-morph-loading'
import type { ModuleSummary, ProgressOverview } from '@/features/hatch-learning/api'
import { REP_HOME_PROGRAMS_PATH } from '@/features/home/repHomeProgramsConstants'
import {
  REP_HOME_NAV_LINK,
  REP_HOME_NAV_LINK_GHOST,
  REP_HOME_PAGE_COLUMN,
  REP_HOME_PAGE_HEADER,
  REP_HOME_PRIMARY_BTN,
  REP_HOME_SECTION_TITLE,
} from '@/features/home/repHomePageChrome'
import { pickResumeModule } from '@/features/home/repHomeResumeUtils'
import { authFetch } from '@/lib/api/authFetch'
import {
  fetchLibraryCourseDetailBundle,
  type LibraryCourseDetailData,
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

const repModuleBtn = cn(REP_HOME_PRIMARY_BTN, 'h-7 shrink-0 px-3 text-[11px]')

const btnPrimary =
  'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-[var(--r-lg)] bg-[color:var(--blue)] px-4 text-[13px] font-semibold text-white shadow-[0_1px_0_rgba(255,255,255,0.14)_inset] transition-colors hover:bg-[color:var(--blue-h)]'
const btnSecondary =
  'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-[var(--r-lg)] border border-[color:rgba(255,255,255,0.14)] bg-[color:var(--s3)] px-4 text-[13px] font-medium text-[color:var(--t1)] transition-colors hover:border-[color:rgba(255,255,255,0.22)] hover:bg-[color:var(--s4)]'

/** Mirrors the loaded course layout — shimmer skeletons instead of a bare spinner. */
function LibraryCourseDetailSkeleton({ showActionBars = true }: { showActionBars?: boolean }) {
  const bar = (className: string) => <div className={cn('sn-sk', className)} aria-hidden />

  return (
    <div
      className="flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]"
      aria-busy="true"
      aria-live="polite"
      aria-label="Loading course"
    >
      <div className={cn('border-b border-[color:rgba(255,255,255,0.08)] bg-[color:var(--s1)]', WORKSPACE_CONTENT_MAX, 'mx-auto w-full')}>
        <div className="flex flex-col gap-6 px-5 pb-8 pt-6 sm:px-8 lg:flex-row lg:items-start lg:justify-between lg:gap-10">
          <div className="flex min-w-0 flex-1 items-start gap-4">
            {bar('mt-0.5 size-10 shrink-0 rounded-xl')}
            <div className="min-w-0 flex-1 space-y-4">
              {bar('h-2.5 w-14')}
              {bar('h-8 w-[min(100%,22rem)] rounded-lg')}
              <div className="space-y-2.5 pt-0.5">
                {bar('h-4 w-full max-w-2xl')}
                {bar('h-4 w-[92%] max-w-xl')}
                {bar('h-4 w-[70%] max-w-lg')}
              </div>
            </div>
          </div>
          {showActionBars ? (
            <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap lg:w-auto lg:justify-end">
              {bar('h-10 w-full rounded-[var(--r-lg)] sm:w-[11.5rem]')}
              {bar('h-10 w-full rounded-[var(--r-lg)] sm:w-32')}
              {bar('h-10 w-full rounded-[var(--r-lg)] sm:w-[9.5rem]')}
            </div>
          ) : null}
        </div>
      </div>

      <div className={cn('mx-auto w-full flex-1 px-5 py-8 sm:px-8', WORKSPACE_CONTENT_MAX)}>
        <div className="overflow-hidden rounded-[var(--r-xl)] border border-[color:rgba(255,255,255,0.10)] bg-[color:var(--s2)] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
          <div className="flex flex-col gap-3 border-b border-[color:rgba(255,255,255,0.08)] bg-[color:var(--s3)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="space-y-2.5">
              {bar('h-5 w-44')}
              {bar('h-3.5 w-56')}
            </div>
            {bar('h-9 w-36 self-start rounded-lg sm:self-auto')}
          </div>
          <div className="space-y-2 p-3 sm:p-4">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="overflow-hidden rounded-[var(--r-lg)] border border-[color:rgba(255,255,255,0.08)] bg-[color:var(--s3)] p-3 sm:p-4"
              >
                <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
                  {bar('size-9 rounded-[var(--r-md)]')}
                  <div className="min-w-0 space-y-2">
                    {bar(
                      i === 0
                        ? 'h-4 w-[min(100%,18rem)]'
                        : i === 1
                          ? 'h-4 w-[min(100%,16rem)]'
                          : 'h-4 w-[min(100%,20rem)]',
                    )}
                    {bar('h-3 w-28')}
                  </div>
                  {bar('h-8 w-11 rounded-md')}
                </div>
              </div>
            ))}
          </div>
        </div>
        <p className="mt-6 text-center text-[12px] font-medium text-[color:var(--t2)]">Fetching course outline…</p>
      </div>
    </div>
  )
}

export function LibraryCourseDetailClient({ courseId }: { courseId: string }) {
  const isRep = useAuthStore((s) => s.role) === 'salesrep'
  const [data, setData] = useState<HatchCourseDetailPayload | null>(null)
  const [progress, setProgress] = useState<ProgressOverview | null>(null)
  const [progressByModuleId, setProgressByModuleId] = useState<Map<string, ModuleSummary>>(() => new Map())
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set())
  const [enrollOpen, setEnrollOpen] = useState(false)

  const backHref = isRep ? REP_HOME_PROGRAMS_PATH : '/library?tab=courses'
  const backLabel = isRep ? 'Back to courses' : 'Back to library'

  const load = useCallback(async () => {
    setLoading(true)
    setErr(null)
    try {
      if (isRep) {
        const bundle = await fetchLibraryCourseDetailBundle(courseId, {
          loadProgress: true,
          repView: true,
        })
        const payload = courseToPayload(bundle.course)
        setData(payload)
        setProgress(bundle.progress)
        setProgressByModuleId(
          new Map((bundle.progress?.modules ?? []).map((m) => [String(m.id), m] as const)),
        )
        const first = payload.modules?.[0]?.id
        if (first) setOpenIds(new Set([first]))
      } else {
        const res = await authFetch<HatchCourseDetailPayload>(
          `/api/library/courses/${encodeURIComponent(courseId)}`,
        )
        if (res.error || !res.data) {
          setErr(res.error || 'Could not load course')
          setData(null)
          setProgress(null)
          setProgressByModuleId(new Map())
        } else {
          setData(res.data)
          setProgress(null)
          setProgressByModuleId(new Map())
          const first = res.data.modules?.[0]?.id
          if (first) setOpenIds(new Set([first]))
        }
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not load course')
      setData(null)
      setProgress(null)
      setProgressByModuleId(new Map())
    }
    setLoading(false)
  }, [courseId, isRep])

  useEffect(() => {
    void load()
  }, [load])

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
  const courseProgressPct = useMemo(() => {
    if (!progress) return 0
    if (typeof progress.progress_percent === 'number') {
      return Math.min(100, Math.max(0, Math.round(progress.progress_percent)))
    }
    const total = progress.total_modules ?? sortedMods.length
    const completed = progress.completed_modules ?? 0
    if (total <= 0) return 0
    return Math.min(100, Math.max(0, Math.round((completed / total) * 100)))
  }, [progress, sortedMods.length])
  const completedModules = progress?.completed_modules ?? 0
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
    if (isRep) {
      return (
        <HatchLearnDashboardShell innerClassName="!px-10 pb-16">
          <div className={REP_HOME_PAGE_COLUMN} aria-busy="true">
            <RouteMorphLoading label="Loading course" variant="embedded" />
          </div>
        </HatchLearnDashboardShell>
      )
    }
    return <LibraryCourseDetailSkeleton showActionBars={!isRep} />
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
        <div className="rounded-[12px] border border-dashed border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-10 text-center">
          <p className="text-[15px] font-semibold text-[color:var(--t1)]">
            {isRep ? 'No modules yet' : 'No courses yet'}
          </p>
          <p className="mx-auto mt-2 max-w-[40ch] text-[14px] leading-relaxed text-[color:var(--t2)]">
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
        <ul className="flex flex-col gap-2">
          {sortedMods.map((mod) => {
            const open = openIds.has(mod.id)
            const blocks = [...(mod.content_blocks ?? [])].sort((a, b) => a.order_index - b.order_index)
            const prog = progressByModuleId.get(mod.id)
            const learnHref = `/hatch/learn/modules/${encodeURIComponent(mod.id)}`
            const repLocked = isRep && Boolean(prog?.is_locked)
            const moduleMeta = isRep
              ? `${blocks.length} lesson${blocks.length === 1 ? '' : 's'} · ${repProgressLabel(prog?.progress_status)}`
              : `${blocks.length} lesson${blocks.length === 1 ? '' : 's'} · ${mod.status}`

            return (
              <li
                key={mod.id}
                className={cn(
                  'overflow-hidden',
                  isRep
                    ? ENTERPRISE_SURFACE_STATIC
                    : 'rounded-[var(--r-lg)] border border-[color:rgba(255,255,255,0.10)] bg-[color:var(--s3)]',
                )}
              >
                <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2 px-3 py-3 sm:gap-3 sm:px-4">
                  <button
                    type="button"
                    className="flex size-9 shrink-0 items-center justify-center rounded-[var(--r-md)] text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)]"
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
                    className="min-w-0 text-left"
                    onClick={() => toggle(mod.id)}
                    aria-expanded={open}
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-semibold leading-snug text-[color:var(--t1)]">
                        {mod.title}
                      </span>
                      {!isRep && mod.status === 'draft' && mod.dna_stale ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[color:color-mix(in_oklab,var(--a)_14%,var(--s4))] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--a)]">
                          <AlertTriangle className="size-2.5" aria-hidden />
                          DNA stale
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-[12px] text-[color:var(--t2)]">{moduleMeta}</span>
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
                    className="border-t border-[color:var(--line2)] bg-[color:var(--s2)] px-2 py-2 sm:px-3"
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
                            className="flex items-center gap-3 rounded-[var(--r-md)] px-3 py-2.5 transition-colors hover:bg-[color:var(--s3)]"
                          >
                            <span className="w-16 shrink-0 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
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
    return (
      <HatchLearnDashboardShell innerClassName="!px-10 pb-16">
        <div className={REP_HOME_PAGE_COLUMN}>
          <header className={REP_HOME_PAGE_HEADER}>
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
                Training program
              </p>
              <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                {data.title || 'Untitled course'}
              </h1>
              <p className="max-w-xl text-[13px] leading-snug text-[color:var(--t2)]">{headerDescription}</p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Link href="/home" className={REP_HOME_NAV_LINK}>
                  <Home className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                  Home
                  <ChevronRight className="size-3.5 text-[color:var(--t2)]" aria-hidden />
                </Link>
                <Link href={REP_HOME_PROGRAMS_PATH} className={REP_HOME_NAV_LINK}>
                  <BookOpen className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                  Your courses
                </Link>
                <Link href="/hatch/learn/analytics" className={REP_HOME_NAV_LINK_GHOST}>
                  Analytics
                </Link>
              </div>
              {startHref ? (
                <div className="pt-2">
                  <Link href={startHref} className={cn(REP_HOME_PRIMARY_BTN, 'h-9 px-5')}>
                    <Play className="size-4 shrink-0" aria-hidden />
                    {startLabel}
                  </Link>
                </div>
              ) : null}
            </div>
            <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:items-end sm:text-right">
              <p className="text-[clamp(2rem,4vw,2.75rem)] font-bold leading-none tracking-[-0.04em] text-[color:var(--t1)] tabular-nums">
                {courseProgressPct}%
              </p>
              <p className="text-[11px] font-medium text-[color:var(--t2)]">complete</p>
              {totalModules > 0 ? (
                <p className="text-[12px] font-semibold text-[color:var(--blue)]">
                  {completedModules} of {totalModules} modules
                </p>
              ) : null}
            </div>
          </header>

          {sortedMods.length > 0 ? (
            <section
              aria-label="Course progress"
              className="rounded-[12px] border border-[color:var(--bb)] bg-[color:var(--blue)]/6 px-5 py-4 sm:px-6"
            >
              <div className="h-2 overflow-hidden rounded-full bg-[color:var(--s4)]">
                <div
                  className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-500"
                  style={{ width: `${courseProgressPct}%` }}
                />
              </div>
            </section>
          ) : null}

          <section className={cn(ENTERPRISE_SURFACE_PANEL, 'overflow-hidden')} aria-labelledby="course-content-heading">
            <div className="flex flex-col gap-3 border-b border-[color:var(--line2)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div>
                <h2 id="course-content-heading" className={REP_HOME_SECTION_TITLE}>
                  Course content
                </h2>
                <p className="mt-1 text-[13px] text-[color:var(--t2)]">
                  {sortedMods.length} module{sortedMods.length === 1 ? '' : 's'} · {totalBlocks} lesson
                  {totalBlocks === 1 ? '' : 's'}
                  {data.updated_at ? ` · Updated ${new Date(data.updated_at).toLocaleDateString()}` : ''}
                </p>
              </div>
              {sortedMods.length > 0 ? (
                <button
                  type="button"
                  className="self-start rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-[12px] font-semibold text-[color:var(--blue)] transition-colors hover:border-[color:var(--bb)] sm:self-auto"
                  onClick={() => (allOpen ? collapseAll() : expandAll())}
                >
                  {allOpen ? 'Collapse all' : 'Expand all modules'}
                </button>
              ) : null}
            </div>
            <div className="p-4 sm:p-5">{curriculumBody}</div>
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
