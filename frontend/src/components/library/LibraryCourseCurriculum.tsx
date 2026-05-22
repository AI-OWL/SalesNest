'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Loader2,
  Lock,
  Plus,
  Play,
  Sparkles,
  Wand2,
} from 'lucide-react'
import type { ModuleSummary } from '@/features/hatch-learning/api'
import {
  addHatchModule,
  generateHatchModuleContent,
  waitForHatchGeneration,
  waitForModuleLessons,
} from '@/lib/library/courseAdminApi'
import { blockMinutes } from '@/lib/library/courseDetailDerivations'
import { libraryModuleEditorHref } from '@/lib/library/moduleEditorHref'
import { cn } from '@/lib/utils'

export type CurriculumModule = {
  id: string
  title: string
  description?: string | null
  order_index: number
  status: string
  dna_stale?: boolean
  content_blocks: {
    id: string
    block_type: string
    order_index: number
    title?: string | null
    content?: unknown
  }[]
}

type LibraryCourseCurriculumProps = {
  courseId: string
  hatchEditHref: string
  modules: CurriculumModule[]
  onChanged: () => void
  /** Sales rep: browse-only — no add, generate, or edit controls. */
  readOnly?: boolean
  progressModules?: ModuleSummary[]
  progressLoading?: boolean
  /** Renders inside course detail panel — matches owner/admin outline styling. */
  embedded?: boolean
  openIds?: Set<string>
  onOpenIdsChange?: (ids: Set<string>) => void
}

function embeddedBlockTitle(b: CurriculumModule['content_blocks'][0]): string {
  const t = typeof b.title === 'string' ? b.title.trim() : ''
  if (t) return t
  return b.block_type.replace(/_/g, ' ')
}

function embeddedBlockKind(blockType: string): string {
  const t = blockType.toLowerCase()
  if (t.includes('video') || t.includes('playback')) return 'Video'
  if (t.includes('read') || t.includes('article') || t.includes('text')) return 'Reading'
  if (t.includes('quiz') || t.includes('assessment')) return 'Quiz'
  if (t.includes('voice') || t.includes('drill')) return 'Practice'
  return 'Lesson'
}

function lessonLabel(b: CurriculumModule['content_blocks'][0]): string {
  const t = typeof b.title === 'string' ? b.title.trim() : ''
  if (t) return t.length > 72 ? `${t.slice(0, 69)}…` : t
  return b.block_type.replace(/_/g, ' ')
}

function kindShort(blockType: string): string {
  const t = blockType.toLowerCase()
  if (t === 'intro') return 'Intro'
  if (t.startsWith('read')) return 'Learn'
  if (t.includes('quiz')) return 'Quiz'
  if (t.startsWith('activity_')) return 'Practice'
  if (t.includes('assessment')) return 'Cert'
  return 'Step'
}

function kindStyle(blockType: string): string {
  const t = blockType.toLowerCase()
  if (t === 'intro') return 'bg-[color:var(--bt)] text-[color:var(--blue)]'
  if (t.startsWith('read')) return 'bg-[color:var(--s4)] text-[color:var(--t2)]'
  if (t.includes('quiz')) return 'bg-[color:var(--at)] text-[color:var(--a)]'
  if (t.startsWith('activity_')) return 'bg-[color:var(--put)] text-[color:var(--pu)]'
  if (t.includes('assessment')) return 'bg-[color:var(--gt)] text-[color:var(--g)]'
  return 'bg-[color:var(--s4)] text-[color:var(--t3)]'
}

function moduleStatusColor(status: string): string {
  const s = status.toLowerCase()
  if (s === 'published') return 'bg-[color:var(--g)]'
  if (s === 'archived') return 'bg-[color:var(--t3)]'
  return 'bg-[color:var(--a)]'
}

function repProgressLabel(status: string | undefined): { text: string; className: string } {
  const s = (status ?? '').toLowerCase()
  if (s === 'completed') {
    return { text: 'Completed', className: 'text-[color:var(--g)]' }
  }
  if (s === 'in_progress') {
    return { text: 'In progress', className: 'text-[color:var(--blue)]' }
  }
  return { text: 'Not started', className: 'text-[color:var(--t3)]' }
}

export function LibraryCourseCurriculum({
  courseId,
  hatchEditHref,
  modules,
  onChanged,
  readOnly = false,
  progressModules = [],
  progressLoading = false,
  embedded = false,
  openIds: controlledOpenIds,
  onOpenIdsChange,
}: LibraryCourseCurriculumProps) {
  const sorted = useMemo(
    () => [...modules].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0)),
    [modules],
  )

  const moduleIdsKey = sorted.map((m) => m.id).join(',')
  const initRef = useRef(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [internalOpenIds, setInternalOpenIds] = useState<Set<string>>(() => new Set())
  const openIds = embedded ? (controlledOpenIds ?? internalOpenIds) : null
  const setOpenIds = embedded
    ? (onOpenIdsChange ?? setInternalOpenIds)
    : null
  const [busy, setBusy] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [genAfterAdd, setGenAfterAdd] = useState(true)

  useEffect(() => {
    initRef.current = false
    setOpenId(null)
    if (embedded && setOpenIds) {
      const first = sorted[0]?.id
      setOpenIds(first ? new Set([first]) : new Set())
    }
  }, [courseId, embedded, setOpenIds, sorted])

  useEffect(() => {
    if (embedded || initRef.current || sorted.length === 0) return
    setOpenId(sorted[0].id)
    initRef.current = true
  }, [embedded, moduleIdsKey, sorted])

  const toggleEmbedded = (id: string) => {
    if (!openIds || !setOpenIds) return
    const next = new Set(openIds)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setOpenIds(next)
  }

  const emptyCount = sorted.filter((m) => (m.content_blocks?.length ?? 0) === 0).length
  const lessonTotal = sorted.reduce((n, m) => n + (m.content_blocks?.length ?? 0), 0)
  const progressById = useMemo(
    () => new Map(progressModules.map((m) => [String(m.id), m])),
    [progressModules],
  )

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3500)
  }

  const runGenerate = async (moduleId?: string) => {
    const key = moduleId ?? 'all'
    setBusy(key)
    showToast(moduleId ? 'Generating module…' : 'Generating all empty modules…')
    const start = await generateHatchModuleContent(courseId, moduleId)
    if (start.error) { showToast(start.error); setBusy(null); return }
    const ok = moduleId
      ? await waitForModuleLessons(courseId, moduleId)
      : await waitForHatchGeneration(courseId)
    setBusy(null)
    showToast(ok ? 'Done' : 'Generation is still running — refresh in a moment')
    onChanged()
  }

  const submitAdd = async () => {
    const title = newTitle.trim()
    if (!title) return
    setBusy('add')
    const { module, error } = await addHatchModule(courseId, { title })
    if (error || !module) { showToast(error ?? 'Failed to add module'); setBusy(null); return }
    setAddOpen(false)
    setNewTitle('')
    setOpenId(module.id)
    onChanged()
    if (genAfterAdd) await runGenerate(module.id)
    else setBusy(null)
  }

  if (embedded && readOnly) {
    if (progressLoading) {
      return (
        <p className="rounded-[var(--r-lg)] px-3 py-8 text-center text-[13px] text-[color:var(--t1)]/72">
          Loading your progress…
        </p>
      )
    }
    if (sorted.length === 0) {
      return (
        <div className="rounded-[var(--r-lg)] border border-dashed border-[color:rgba(255,255,255,0.12)] bg-[color:var(--s1)] px-5 py-10 text-center">
          <p className="text-[15px] font-semibold text-[color:var(--t1)]">No modules yet</p>
          <p className="mx-auto mt-2 max-w-[40ch] text-[14px] leading-relaxed text-[color:var(--t1)]/75">
            Modules for this program are not available on your path yet. Check back soon or contact your admin.
          </p>
        </div>
      )
    }
    return (
      <ul className="flex flex-col gap-2">
        {sorted.map((mod) => {
          const open = openIds?.has(mod.id) ?? false
          const blocks = [...(mod.content_blocks ?? [])].sort((a, b) => a.order_index - b.order_index)
          const prog = progressById.get(mod.id)
          const repLocked = Boolean(prog?.is_locked)
          const learnHref = `/hatch/learn/modules/${encodeURIComponent(mod.id)}`
          const repLabel = repProgressLabel(prog?.progress_status)

          return (
            <li
              key={mod.id}
              className="overflow-hidden rounded-[var(--r-lg)] border border-[color:rgba(255,255,255,0.10)] bg-[color:var(--s3)]"
            >
              <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2 px-3 py-3 sm:gap-3 sm:px-4">
                <button
                  type="button"
                  className="flex size-9 shrink-0 items-center justify-center rounded-[var(--r-md)] text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)]"
                  onClick={() => toggleEmbedded(mod.id)}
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
                  onClick={() => toggleEmbedded(mod.id)}
                  aria-expanded={open}
                >
                  <span className="text-[15px] font-semibold leading-snug text-[color:var(--t1)]">{mod.title}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-[color:var(--t1)]/65">
                    <span>
                      {blocks.length} lesson{blocks.length === 1 ? '' : 's'}
                    </span>
                    <span aria-hidden>·</span>
                    <span className={cn('font-medium', repLabel.className)}>{repLabel.text}</span>
                  </span>
                </button>
                {repLocked ? (
                  <span className="inline-flex shrink-0 items-center gap-1 px-2.5 py-1.5 text-[12px] font-semibold text-[color:var(--t3)]">
                    <Lock className="size-3.5 shrink-0" aria-hidden />
                    Locked
                  </span>
                ) : (
                  <Link
                    href={learnHref}
                    className="shrink-0 rounded-[var(--r-md)] px-2.5 py-1.5 text-[12px] font-semibold text-[color:var(--blue)] transition-colors hover:bg-[color:var(--bt)]"
                    onClick={(e) => e.stopPropagation()}
                  >
                    Open module
                  </Link>
                )}
              </div>
              {open ? (
                <div
                  id={`module-panel-${mod.id}`}
                  className="border-t border-[color:rgba(255,255,255,0.08)] bg-[color:var(--s2)] px-2 py-2 sm:px-3"
                >
                  {blocks.length === 0 ? (
                    <p className="rounded-[var(--r-md)] px-3 py-4 text-center text-[13px] leading-relaxed text-[color:var(--t1)]/72">
                      No lessons in this module yet.
                    </p>
                  ) : (
                    <ul className="space-y-0.5">
                      {blocks.map((b) => (
                        <li
                          key={b.id}
                          className="flex items-center gap-3 rounded-[var(--r-md)] px-3 py-2.5 transition-colors hover:bg-[color:var(--s3)]"
                        >
                          <span className="w-16 shrink-0 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t1)]/55">
                            {embeddedBlockKind(b.block_type)}
                          </span>
                          <span className="min-w-0 flex-1 text-[14px] text-[color:var(--t1)]">
                            {embeddedBlockTitle(b)}
                          </span>
                          {!repLocked ? (
                            <Link
                              href={learnHref}
                              className="shrink-0 text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
                            >
                              Open
                            </Link>
                          ) : null}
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
    )
  }

  return (
    <div className="space-y-5">

      {/* ── Toolbar ── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
            {readOnly ? 'Your path' : 'Course content'}
          </p>
          <p className="mt-0.5 text-[13px] text-[color:var(--t2)]">
            <span className="font-semibold text-[color:var(--t1)]">{sorted.length}</span> modules ·{' '}
            <span className="font-semibold text-[color:var(--t1)]">{lessonTotal}</span> lessons
            {readOnly ? (
              <span className="text-[color:var(--t3)]"> — open a module to continue learning</span>
            ) : null}
          </p>
        </div>
        {!readOnly ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] px-3 text-[12px] font-medium text-[color:var(--t1)] transition-colors duration-150 hover:bg-[color:var(--s3)]"
              onClick={() => setAddOpen((v) => !v)}
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Add module
            </button>
            {emptyCount > 0 && (
              <button
                type="button"
                disabled={busy !== null}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3 text-[12px] font-semibold text-white transition-opacity duration-150 hover:opacity-90 disabled:opacity-50"
                onClick={() => void runGenerate()}
              >
                {busy === 'all'
                  ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  : <Sparkles className="size-3.5" aria-hidden="true" />
                }
                Generate {emptyCount} empty
              </button>
            )}
            <Link
              href={hatchEditHref}
              className="inline-flex h-8 items-center rounded-lg px-3 text-[12px] font-semibold text-[color:var(--blue)] transition-colors duration-150 hover:bg-[color:var(--bt)]"
            >
              Hatch editor
            </Link>
          </div>
        ) : null}
      </div>

      {readOnly && progressLoading ? (
        <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-8 text-center text-[13px] text-[color:var(--t2)]">
          Loading your progress…
        </div>
      ) : null}

      {/* Toast notification */}
      {toast && (
        <div className="rounded-[10px] border border-[color:var(--bb)] bg-[color:var(--bt)] px-4 py-3 text-[12px] font-medium text-[color:var(--blue)]">
          {toast}
        </div>
      )}

      {/* Add module form (admin only) */}
      {!readOnly && addOpen && (
        <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-5 shadow-[0_2px_12px_rgba(0,0,0,0.18)]">
          <p className="text-[13px] font-semibold tracking-[-0.01em] text-[color:var(--t1)]">New module</p>
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Module title"
            className="mt-3 w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-3.5 py-2.5 text-[14px] text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] focus:border-[color:var(--blue)] focus:ring-2 focus:ring-[color:var(--bt)]"
          />
          <label className="mt-3 flex cursor-pointer items-center gap-2 text-[12px] text-[color:var(--t2)]">
            <input
              type="checkbox"
              checked={genAfterAdd}
              onChange={(e) => setGenAfterAdd(e.target.checked)}
              className="accent-[color:var(--blue)]"
            />
            Generate lessons after create
          </label>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              disabled={!newTitle.trim() || busy !== null}
              className="inline-flex h-8 items-center rounded-lg bg-[color:var(--blue)] px-4 text-[12px] font-semibold text-white transition-opacity duration-150 hover:opacity-90 disabled:opacity-50"
              onClick={() => void submitAdd()}
            >
              Create
            </button>
            <button
              type="button"
              className="h-8 px-3 text-[12px] text-[color:var(--t2)] transition-colors duration-150 hover:text-[color:var(--t1)]"
              onClick={() => setAddOpen(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* ── Module cards — one elevated card per module ── */}
      {sorted.length === 0 ? (
        <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-6 py-14 text-center shadow-[0_2px_12px_rgba(0,0,0,0.18)]">
          <p className="text-[14px] font-medium text-[color:var(--t2)]">No modules yet.</p>
          <p className="mt-1 text-[12px] text-[color:var(--t3)]">
            {readOnly
              ? 'Modules for this program are not available on your path yet. Check back soon or contact your admin.'
              : 'Use the Add module button above to get started.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {sorted.map((mod, index) => {
            const open = openId === mod.id
            const blocks = [...(mod.content_blocks ?? [])].sort((a, b) => a.order_index - b.order_index)
            const empty = blocks.length === 0
            const prog = progressById.get(mod.id)
            const repLocked = readOnly && Boolean(prog?.is_locked)
            const repLabel = readOnly ? repProgressLabel(prog?.progress_status) : null
            const learnHref = `/hatch/learn/modules/${encodeURIComponent(mod.id)}`

            return (
              <div
                key={mod.id}
                className={cn(
                  'overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] shadow-[0_2px_12px_rgba(0,0,0,0.22)]',
                  'transition-[box-shadow,border-color] duration-200',
                  open
                    ? 'border-[color:rgba(255,255,255,0.10)] shadow-[0_4px_18px_rgba(0,0,0,0.28)]'
                    : 'hover:border-[color:rgba(255,255,255,0.10)] hover:shadow-[0_4px_18px_rgba(0,0,0,0.28)]',
                )}
              >
                {/* ── Module header row ── */}
                <div className="flex items-center gap-3 px-5 py-4">
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
                    onClick={() => setOpenId(open ? null : mod.id)}
                    aria-expanded={open}
                  >
                    {/* Chevron */}
                    <span className="flex size-5 shrink-0 items-center justify-center text-[color:var(--t3)]">
                      {open
                        ? <ChevronDown className="size-4" aria-hidden="true" />
                        : <ChevronRight className="size-4" aria-hidden="true" />
                      }
                    </span>

                    {/* Index badge */}
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[color:var(--bt)] text-[12px] font-bold tracking-tight text-[color:var(--blue)]">
                      {index + 1}
                    </span>

                    {/* Title + meta */}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold tracking-[-0.01em] text-[color:var(--t1)]">
                        {mod.title}
                      </span>
                      <span className="mt-0.5 flex items-center gap-2 text-[11px] text-[color:var(--t3)]">
                        {empty
                          ? <span className="font-medium text-[color:var(--a)]">No lessons</span>
                          : `${blocks.length} ${blocks.length === 1 ? 'lesson' : 'lessons'}`
                        }
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <span className={cn('size-1.5 rounded-full', moduleStatusColor(mod.status))} aria-hidden="true" />
                          <span className="capitalize">{mod.status}</span>
                        </span>
                      </span>
                    </span>
                  </button>

                  {/* Row actions */}
                  <div className="flex shrink-0 items-center gap-2">
                    {readOnly ? (
                      <>
                        {repLabel ? (
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 text-[11px] font-semibold',
                              repLabel.className,
                            )}
                          >
                            {prog?.progress_status === 'completed' ? (
                              <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
                            ) : null}
                            {repLabel.text}
                          </span>
                        ) : null}
                        {repLocked ? (
                          <span className="inline-flex h-7 items-center gap-1 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s4)] px-2.5 text-[11px] font-medium text-[color:var(--t3)]">
                            <Lock className="size-3 shrink-0" aria-hidden />
                            Locked
                          </span>
                        ) : (
                          <Link
                            href={learnHref}
                            className="inline-flex h-7 items-center gap-1 rounded-lg bg-[color:var(--blue)] px-2.5 text-[11px] font-semibold text-white transition-opacity hover:opacity-90"
                          >
                            <Play className="size-3 shrink-0" aria-hidden />
                            Open module
                          </Link>
                        )}
                      </>
                    ) : (
                      <>
                        {(empty || mod.dna_stale) && (
                          <button
                            type="button"
                            disabled={busy !== null}
                            title="Generate lessons with Hatch"
                            className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-2.5 text-[11px] font-semibold text-white transition-opacity duration-150 hover:opacity-90 disabled:opacity-50"
                            onClick={() => void runGenerate(mod.id)}
                          >
                            {busy === mod.id
                              ? <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                              : <>
                                  <Wand2 className="size-3" aria-hidden="true" />
                                  <span className="hidden sm:inline">Generate</span>
                                </>
                            }
                          </button>
                        )}
                        <Link
                          href={libraryModuleEditorHref(mod.id, courseId)}
                          className="inline-flex h-7 items-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s4)] px-2.5 text-[11px] font-medium text-[color:var(--t2)] transition-colors duration-150 hover:border-[color:rgba(255,255,255,0.12)] hover:text-[color:var(--t1)]"
                        >
                          Edit
                        </Link>
                      </>
                    )}
                  </div>
                </div>

                {/* ── Expanded lesson list ── */}
                {open && (
                  <div className="border-t border-[color:var(--line)] bg-[color:var(--s2)]">
                    {empty ? (
                      <p className="px-[72px] py-5 text-[13px] text-[color:var(--t2)]">
                        {readOnly
                          ? 'Lessons for this module are not published yet.'
                          : (
                            <>
                              No lessons yet — use{' '}
                              <strong className="font-semibold text-[color:var(--t1)]">Generate</strong> to
                              create Hatch-powered content.
                            </>
                          )}
                      </p>
                    ) : (
                      <ul>
                        {blocks.map((b, bi) => (
                          <li
                            key={b.id}
                            className="flex items-center gap-3 border-b border-[color:var(--line)] px-[72px] py-3 last:border-0"
                          >
                            {/* Lesson index */}
                            <span className="w-5 shrink-0 text-center text-[11px] tabular-nums text-[color:var(--t3)]">
                              {bi + 1}
                            </span>

                            {/* Title */}
                            <span className="min-w-0 flex-1 truncate text-[13px] tracking-[-0.01em] text-[color:var(--t1)]">
                              {lessonLabel(b)}
                            </span>

                            {/* Type badge */}
                            <span className={cn(
                              'shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                              kindStyle(b.block_type),
                            )}>
                              {kindShort(b.block_type)}
                            </span>

                            {/* Duration */}
                            <span className="w-8 shrink-0 text-right text-[11px] tabular-nums text-[color:var(--t3)]">
                              {blockMinutes(b.block_type)}m
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
