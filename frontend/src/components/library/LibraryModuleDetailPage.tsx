'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Clock,
  Layers,
  Library,
  PenLine,
  Sparkles,
  Users,
} from 'lucide-react'
import type { ModuleCategory, ModuleLesson, ModuleStatus, TrainingModule } from '@/types/module'
import { libraryModuleEditorHref } from '@/lib/library/moduleEditorHref'
import { getModuleProxyAuthHeaders } from '@/lib/library/moduleProxyAuth'
import { cn } from '@/lib/utils'

function statusLabel(status: TrainingModule['status']): string {
  if (status === 'live') return 'Live'
  if (status === 'in_review') return 'In review'
  if (status === 'draft') return 'Draft'
  return 'Archived'
}

function statusBadgeStyles(status: ModuleStatus): string {
  switch (status) {
    case 'live':
      return 'bg-[color:color-mix(in_oklab,var(--g)_14%,var(--s3))] text-[color:var(--g)] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
    case 'in_review':
      return 'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
    case 'archived':
      return 'bg-[color:var(--s4)] text-[color:var(--t3)] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]'
    default:
      return 'bg-[color:color-mix(in_oklab,var(--a)_12%,var(--s3))] text-[color:var(--t1)] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
  }
}

const CATEGORY_LABEL: Record<ModuleCategory, string> = {
  cold_call: 'Cold call',
  enterprise: 'Enterprise',
  objections: 'Objections',
  closing: 'Closing',
  new_hire: 'New hire',
  coaching: 'Coaching',
  custom: 'Custom',
}

function lessonTypeLabel(t: string): string {
  const m: Record<string, string> = {
    voice_drill: 'Voice drill',
    ai_scored: 'AI scored',
    reading: 'Reading',
  }
  return m[t] ?? t.replace(/_/g, ' ')
}

function formatShortDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

type HatchContentBlockApi = {
  id: string
  block_type: string
  order_index: number
  content?: Record<string, unknown> | null
}

type HatchModuleApi = {
  id: string
  course_id: string
  title: string
  description?: string | null
  status: string
  content_blocks?: HatchContentBlockApi[]
  created_at?: string
  updated_at?: string
}

type HatchCourseApi = {
  id: string
  modules?: HatchModuleApi[]
}

function hatchStatusToModuleStatus(s: string): ModuleStatus {
  if (s === 'published') return 'live'
  if (s === 'ready') return 'in_review'
  if (s === 'archived') return 'archived'
  return 'draft'
}

function blockToLesson(block: HatchContentBlockApi, index: number): ModuleLesson {
  const content = block.content || {}
  const fromContent =
    (typeof content.title === 'string' && content.title) ||
    (typeof content.markdown === 'string' && content.markdown.trim().slice(0, 80)) ||
    ''
  const title =
    fromContent ||
    (block.block_type ? block.block_type.replace(/_/g, ' ') : `Lesson ${index + 1}`)
  const type: ModuleLesson['type'] =
    block.block_type.includes('call') || block.block_type.includes('voice')
      ? 'voice_drill'
      : 'reading'
  return {
    id: block.id,
    title,
    type,
    duration_minutes: 5,
    order: block.order_index ?? index + 1,
  }
}

function mapHatchModuleApiToTrainingModule(m: HatchModuleApi): TrainingModule {
  const blocks = Array.isArray(m.content_blocks) ? m.content_blocks : []
  const nowIso = new Date().toISOString()
  return {
    id: m.id,
    hatch_course_id: m.course_id,
    title: m.title,
    description: m.description ?? '',
    type_label: 'Course module',
    category: 'custom',
    status: hatchStatusToModuleStatus(m.status),
    lesson_count: blocks.length,
    estimated_minutes: Math.max(5, blocks.length * 5),
    lessons: blocks.map((b, i) => blockToLesson(b, i)),
    assigned_reps: [],
    created_by: '—',
    created_at: m.created_at || nowIso,
    updated_at: m.updated_at || nowIso,
  }
}

function mapLibraryApiJsonToTrainingModule(raw: unknown, routeModuleId: string): TrainingModule | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  if (Array.isArray(o.modules)) {
    const course = raw as HatchCourseApi
    const list = course.modules || []
    if (!list.length) return null
    const match = list.find((m) => m.id === routeModuleId) ?? list[0]
    return mapHatchModuleApiToTrainingModule(match)
  }
  if ('content_blocks' in o && typeof o.id === 'string') {
    return mapHatchModuleApiToTrainingModule(raw as HatchModuleApi)
  }
  return null
}

/** Matches workspace / Company DNA content rail — uses full main column width. */
const MODULE_PAGE_GUTTER = 'mx-auto w-full max-w-[1400px] px-6 sm:px-8 lg:px-10'

/** Borderless slabs — depth from `--bg` via inset highlight + soft drop shadow (workspace rails). */
const MODULE_PRIMARY_SLAB =
  'rounded-2xl bg-[color:var(--s1)] shadow-[inset_0_1px_0_rgba(255,255,255,0.045),0_24px_60px_-32px_rgba(0,0,0,0.78)]'
const MODULE_STAT_WELL =
  'rounded-xl bg-[color:var(--s2)] shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_0_rgba(0,0,0,0.35)]'
const MODULE_SECONDARY_SLAB =
  'rounded-2xl bg-[color:var(--s2)] shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_20px_48px_-30px_rgba(0,0,0,0.68)]'
const MODULE_LESSON_ROW =
  'rounded-xl bg-[color:var(--s2)] shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] transition-[box-shadow,background-color] hover:bg-[color:color-mix(in_oklab,var(--t1)_5%,var(--s2))]'

function purposeCopy(mod: TrainingModule): string {
  if (mod.status === 'live') {
    return 'This live training is what reps see in their path. Use this page to scan structure and timing before assigning or updating content in Hatch.'
  }
  if (mod.status === 'in_review') {
    return 'In review — confirm lessons and copy match your program, then publish or send back to draft from Hatch.'
  }
  if (mod.status === 'archived') {
    return 'Archived module — read-only overview. Restore or duplicate from the library if you need it again.'
  }
  return 'Drafts live here until you add lessons in Hatch and connect them to a course. This page is your overview: what the module is for, how long it runs, and who it is for.'
}

export function LibraryModuleDetailPage({ moduleId }: { moduleId: string }) {
  const [mod, setMod] = useState<TrainingModule | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    setErr(null)
    try {
      const headers = await getModuleProxyAuthHeaders()
      const res = await fetch(`/api/modules/${encodeURIComponent(moduleId)}`, { headers })
      if (!res.ok) {
        setMod(null)
        setErr(
          res.status === 404
            ? 'Module not found'
            : res.status === 401
              ? 'Sign in required to load this course.'
              : 'Could not load this module.',
        )
        return
      }
      const raw: unknown = await res.json()
      const mapped = mapLibraryApiJsonToTrainingModule(raw, moduleId)
      if (!mapped) {
        setMod(null)
        setErr('Module not found')
        return
      }
      setMod(mapped)
    } catch {
      setMod(null)
      setErr('Could not load this module.')
    } finally {
      setLoading(false)
    }
  }, [moduleId])

  useEffect(() => {
    void load()
  }, [load])

  const hatchEditor = mod ? libraryModuleEditorHref(mod.id) : '#'

  const sortedLessons = useMemo(() => {
    if (!mod?.lessons?.length) return []
    return [...mod.lessons].sort((a, b) => a.order - b.order)
  }, [mod])

  if (loading) {
    return (
      <div className="sn-library-page flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]">
        <div className={`flex flex-1 flex-col gap-6 py-10 ${MODULE_PAGE_GUTTER}`}>
          <div className="h-3 w-40 animate-pulse rounded-md bg-[color:var(--s4)]" />
          <div className="h-48 animate-pulse rounded-2xl bg-[color:var(--s2)]" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl bg-[color:var(--s2)]" />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-2xl bg-[color:var(--s2)]" />
          <span className="sr-only">Loading module</span>
        </div>
      </div>
    )
  }

  if (err || !mod) {
    return (
      <div className="sn-library-page flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]">
        <div className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-6 px-6 py-16 text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-[color:var(--s2)] shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_0_rgba(0,0,0,0.35)]">
            <BookOpen className="size-7 text-[color:var(--t3)]" aria-hidden />
          </div>
          <div>
            <p className="text-[17px] font-semibold text-[color:var(--t1)]">We couldn’t open this module</p>
            <p className="mt-2 text-[14px] leading-relaxed text-[color:var(--t2)]">{err ?? 'Module not found'}</p>
          </div>
          <Link
            href="/library"
            className="inline-flex items-center gap-2 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-5 py-2.5 text-[13px] font-semibold text-[color:var(--t1)] transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)]"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Back to library
          </Link>
        </div>
      </div>
    )
  }

  const assigned = mod.assigned_reps.length
  const hasLessons = mod.lessons.length > 0

  return (
    <div className="sn-library-page flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]">
      <div className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto">
        <div className={`${MODULE_PAGE_GUTTER} pb-16 pt-5 sm:pb-20 sm:pt-7`}>
          <nav className="mb-5 flex flex-wrap items-center gap-1.5 text-[12px] text-[color:var(--t3)]" aria-label="Breadcrumb">
            <Link href="/library" className="inline-flex items-center gap-1 font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--blue)]">
              <Library className="size-3.5 shrink-0 opacity-80" aria-hidden />
              Library
            </Link>
            <ChevronRight className="size-3.5 shrink-0 opacity-50" aria-hidden />
            <span className="min-w-0 truncate font-medium text-[color:var(--t1)]">{mod.title}</span>
          </nav>

          <header className={cn('p-5 sm:p-7', MODULE_PRIMARY_SLAB)}>
            <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
              <div className="flex min-w-0 gap-4">
                <Link
                  href="/library"
                  aria-label="Back to library"
                  className="mt-1 flex size-11 shrink-0 items-center justify-center rounded-xl bg-[color:var(--s2)] text-[color:var(--t2)] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition-colors hover:bg-[color:var(--bt)] hover:text-[color:var(--blue)]"
                >
                  <ArrowLeft className="size-[18px]" strokeWidth={2} aria-hidden />
                </Link>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--blue)]">Training module</p>
                  <h1 className="mt-1.5 text-[26px] font-semibold leading-[1.15] tracking-[-0.03em] text-[color:var(--t1)] sm:text-[30px]">
                    {mod.title}
                  </h1>
                  <p className="mt-3 max-w-[min(100%,52rem)] text-[14px] leading-relaxed text-[color:var(--t2)] lg:max-w-[60rem]">
                    {purposeCopy(mod)}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <span className="inline-flex items-center rounded-full bg-[color:var(--s2)] px-3 py-1 text-[11px] font-medium text-[color:var(--t2)] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
                      {mod.type_label}
                    </span>
                    <span className="inline-flex items-center rounded-full bg-[color:var(--s2)] px-3 py-1 text-[11px] font-medium text-[color:var(--t2)] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
                      {CATEGORY_LABEL[mod.category] ?? mod.category}
                    </span>
                    <span
                      className={cn(
                        'inline-flex items-center rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-wide',
                        statusBadgeStyles(mod.status),
                      )}
                    >
                      {statusLabel(mod.status)}
                    </span>
                    {mod.track_id ? (
                      <Link
                        href={`/library/tracks/${encodeURIComponent(mod.track_id)}`}
                        className="inline-flex items-center gap-1 rounded-full bg-[color:var(--s2)] px-3 py-1 text-[11px] font-medium text-[color:var(--blue)] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition-colors hover:bg-[color:var(--bt)]"
                      >
                        <Layers className="size-3" aria-hidden />
                        View track
                      </Link>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center lg:flex-col lg:items-stretch">
                <Link
                  href={hatchEditor}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[color:var(--blue)] px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
                >
                  <PenLine className="size-4 shrink-0 opacity-95" aria-hidden />
                  Open in Hatch editor
                </Link>
              </div>
            </div>

            <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:gap-4">
              <div className={cn('px-4 py-3.5 lg:px-5 lg:py-4', MODULE_STAT_WELL)}>
                <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
                  <BookOpen className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                  Lessons
                </div>
                <p className="mt-2 text-[24px] font-semibold tabular-nums leading-none text-[color:var(--t1)]">{mod.lesson_count}</p>
                <p className="mt-1 text-[11px] text-[color:var(--t3)]">In this module</p>
              </div>
              <div className={cn('px-4 py-3.5 lg:px-5 lg:py-4', MODULE_STAT_WELL)}>
                <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
                  <Clock className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                  Seat time
                </div>
                <p className="mt-2 text-[24px] font-semibold tabular-nums leading-none text-[color:var(--t1)]">{mod.estimated_minutes}</p>
                <p className="mt-1 text-[11px] text-[color:var(--t3)]">Minutes est.</p>
              </div>
              <div className={cn('px-4 py-3.5 lg:px-5 lg:py-4', MODULE_STAT_WELL)}>
                <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
                  <Users className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                  Assigned
                </div>
                <p className="mt-2 text-[24px] font-semibold tabular-nums leading-none text-[color:var(--t1)]">{assigned}</p>
                <p className="mt-1 text-[11px] text-[color:var(--t3)]">{assigned === 0 ? 'Not assigned yet' : 'Reps on this module'}</p>
              </div>
              <div className={cn('px-4 py-3.5 lg:px-5 lg:py-4', MODULE_STAT_WELL)}>
                <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
                  <CalendarDays className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                  Updated
                </div>
                <p className="mt-2 text-[14px] font-semibold leading-snug text-[color:var(--t1)]">{formatShortDate(mod.updated_at)}</p>
                <p className="mt-1 text-[11px] text-[color:var(--t3)]">Created {formatShortDate(mod.created_at)}</p>
              </div>
            </div>
          </header>

          <div className="mt-6 space-y-4">
            {mod.built_from_dna_at ? (
              <div className="flex gap-3 rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s2))] px-4 py-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_14px_36px_-22px_rgba(0,0,0,0.55)] sm:px-5">
                <Sparkles className="mt-0.5 size-5 shrink-0 text-[color:var(--blue)]" aria-hidden />
                <div>
                  <p className="text-[13px] font-semibold text-[color:var(--t1)]">Built from Company DNA</p>
                  <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t2)]">
                    Snapshot {new Date(mod.built_from_dna_at).toLocaleString()} — this module keeps that context until you regenerate from the library.
                  </p>
                </div>
              </div>
            ) : null}

            {mod.status === 'draft' && mod.dna_stale ? (
              <div className="flex gap-3 rounded-xl bg-[color:color-mix(in_oklab,var(--a)_12%,var(--s2))] px-4 py-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_14px_36px_-22px_rgba(0,0,0,0.55)] sm:px-5">
                <AlertTriangle className="mt-0.5 size-5 shrink-0 text-[color:var(--a)]" aria-hidden />
                <div>
                  <p className="text-[13px] font-semibold text-[color:var(--t1)]">Company DNA has changed since this was built</p>
                  <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t2)]">
                    Regenerate from the library editor when you are ready so drills match your latest profile.
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 xl:grid-cols-12 xl:gap-8">
            <section className={cn('p-5 sm:p-7 xl:col-span-5', MODULE_PRIMARY_SLAB)}>
            <div className="flex flex-col gap-1 border-b border-[color:var(--line)] pb-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--blue)]">What reps practice</h2>
                <p className="mt-1 text-[16px] font-semibold text-[color:var(--t1)]">Module summary</p>
              </div>
              {!hasLessons && mod.status === 'draft' ? (
                <p className="text-[12px] text-[color:var(--t3)]">No lesson list yet — start in Hatch</p>
              ) : null}
            </div>
            <p className="mt-5 text-[15px] leading-relaxed text-[color:var(--t2)]">{mod.description || 'No short description was added. Add one in Hatch so managers know what this module covers.'}</p>
          </section>

            <section className={cn('p-5 sm:p-7 xl:col-span-7', MODULE_PRIMARY_SLAB)}>
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--blue)]">Lesson plan</h2>
                <p className="mt-1 text-[16px] font-semibold text-[color:var(--t1)]">
                  {hasLessons ? `${mod.lessons.length} lesson${mod.lessons.length === 1 ? '' : 's'}` : 'Structure coming next'}
                </p>
              </div>
              {hasLessons ? (
                <p className="text-[12px] text-[color:var(--t3)]">Order and duration as reps will see them</p>
              ) : null}
            </div>

            {!hasLessons ? (
              <div className={cn('mt-6 px-5 py-8 text-center sm:px-8 xl:text-left', MODULE_STAT_WELL)}>
                <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-[color:var(--s3)] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] xl:mx-0">
                  <Layers className="size-6 text-[color:var(--blue)]" aria-hidden />
                </div>
                <p className="mt-4 text-[15px] font-semibold text-[color:var(--t1)]">No lessons in this module yet</p>
                <p className="mx-auto mt-2 max-w-[44ch] text-[13px] leading-relaxed text-[color:var(--t2)] xl:mx-0 xl:max-w-[52ch]">
                  Hatch is where lessons, activities, and course wiring live. Open the editor to add your first block, or return to the library to duplicate a template.
                </p>
                <ol className="mx-auto mt-6 max-w-md space-y-3 text-left text-[13px] text-[color:var(--t2)] xl:mx-0 xl:max-w-none">
                  <li className="flex gap-3">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[color:var(--bt)] text-[11px] font-bold text-[color:var(--blue)]">1</span>
                    <span>Open <strong className="font-semibold text-[color:var(--t1)]">Hatch editor</strong> for this module.</span>
                  </li>
                  <li className="flex gap-3">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[color:var(--bt)] text-[11px] font-bold text-[color:var(--blue)]">2</span>
                    <span>Add lessons (voice drills, reading, scored steps) and estimated time.</span>
                  </li>
                  <li className="flex gap-3">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[color:var(--bt)] text-[11px] font-bold text-[color:var(--blue)]">3</span>
                    <span>Connect the module to a course so assignments and reporting light up.</span>
                  </li>
                </ol>
                <div className="mt-8 flex flex-col items-stretch justify-center gap-2 sm:flex-row sm:justify-center xl:justify-start">
                  <Link
                    href={hatchEditor}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[color:var(--blue)] px-5 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
                  >
                    <PenLine className="size-4" aria-hidden />
                    Add lessons in Hatch
                  </Link>
                  <Link
                    href="/library"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-5 py-2.5 text-[13px] font-semibold text-[color:var(--t1)] transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)]"
                  >
                    Browse library
                  </Link>
                </div>
              </div>
            ) : (
              <ul className="mt-5 space-y-2">
                {sortedLessons.map((lesson, i) => (
                  <li
                    key={lesson.id}
                    className={cn(MODULE_LESSON_ROW, 'flex items-center justify-between gap-3 px-4 py-3.5 text-left')}
                  >
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium text-[color:var(--t1)]">
                        {i + 1}. {lesson.title}
                      </p>
                      <p className="mt-0.5 text-[12px] text-[color:var(--t3)]">{lessonTypeLabel(lesson.type)}</p>
                    </div>
                    <span className="shrink-0 rounded-md bg-[color:var(--s3)] px-2 py-1 text-[11px] font-medium tabular-nums text-[color:var(--t2)]">
                      {lesson.duration_minutes} min
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          </div>

          {assigned > 0 ? (
            <section className={cn('mt-6 px-5 py-4 sm:px-6', MODULE_SECONDARY_SLAB)}>
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">Assigned reps</h3>
              <ul className="mt-3 flex flex-wrap gap-2">
                {mod.assigned_reps.map((r) => (
                  <li
                    key={r.id}
                    className="inline-flex items-center gap-2 rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] py-1 pl-1 pr-3 text-[12px] font-medium text-[color:var(--t1)]"
                  >
                    <span className="flex size-7 items-center justify-center rounded-full bg-[color:var(--bt)] text-[10px] font-bold text-[color:var(--blue)]" aria-hidden>
                      {r.initials}
                    </span>
                    <span className="max-w-[12rem] truncate">{r.name}</span>
                    <span className="tabular-nums text-[11px] text-[color:var(--t3)]">{r.completion_pct}%</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : mod.status !== 'archived' ? (
            <p className="mt-6 text-center text-[12px] text-[color:var(--t3)]">Assign reps from Hatch once this module is on a published path.</p>
          ) : null}

          <div className="mt-10 flex flex-col-reverse gap-2 border-t border-[color:var(--line)] pt-8 sm:flex-row sm:items-center sm:justify-between">
            <Link
              href="/library"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-transparent py-2.5 text-[13px] font-semibold text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]"
            >
              <ArrowLeft className="size-4" aria-hidden />
              Back to library
            </Link>
            <Link
              href={hatchEditor}
              className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-[color:var(--blue)] px-5 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
            >
              Continue in Hatch
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
