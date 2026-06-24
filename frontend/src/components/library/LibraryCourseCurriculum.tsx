'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ChevronDown,
  ChevronRight,
  Loader2,
  Plus,
  Sparkles,
  Wand2,
} from 'lucide-react'
import {
  addHatchModule,
  generateHatchModuleContent,
  waitForHatchGeneration,
  waitForModuleLessons,
} from '@/lib/library/courseAdminApi'
import { blockMinutes } from '@/lib/library/courseDetailDerivations'
import { libraryLessonDetailHref } from '@/lib/library/lessonDetailHref'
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
}

const KIND_LABEL: Record<string, string> = {
  intro: 'Introduction',
  read: 'Reading',
  quiz: 'Quiz',
  complete: 'Completion',
}

function lessonKindName(blockType: string): string {
  const t = blockType.toLowerCase()
  if (KIND_LABEL[t]) return KIND_LABEL[t]
  if (t.startsWith('read')) return 'Reading'
  if (t.startsWith('activity_')) return 'Practice'
  if (t.includes('assessment')) return 'Certification'
  if (t.includes('quiz')) return 'Quiz'
  return 'Lesson'
}

/** Short row title — avoids harsh long AI topic strings in the list. */
function lessonRowTitle(block: CurriculumModule['content_blocks'][0], index: number): string {
  return `Lesson ${index + 1} · ${lessonKindName(block.block_type)}`
}

function lessonRowHint(block: CurriculumModule['content_blocks'][0]): string | null {
  const t = typeof block.title === 'string' ? block.title.trim() : ''
  if (!t || t.length < 16) return null
  return t.length > 64 ? `${t.slice(0, 61)}…` : t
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

function kindPill(blockType: string): string {
  const t = blockType.toLowerCase()
  if (t === 'intro') return 'bg-[color:var(--bt)] text-[color:var(--blue)]'
  if (t.includes('quiz')) return 'bg-[color:var(--at)] text-[color:var(--a)]'
  if (t.startsWith('activity_')) return 'bg-[color:var(--put)] text-[color:var(--pu)]'
  if (t.includes('assessment')) return 'bg-[color:var(--gt)] text-[color:var(--g)]'
  return 'bg-[color:var(--s3)] text-[color:var(--t3)]'
}

function statusMeta(mod: CurriculumModule, empty: boolean): { label: string; dot: string } {
  const s = mod.status.toLowerCase()
  if (empty) return { label: 'Needs lessons', dot: 'bg-[color:var(--a)]' }
  if (mod.dna_stale) return { label: 'Needs refresh', dot: 'bg-[color:var(--a)]' }
  if (s === 'published') return { label: 'Live', dot: 'bg-[color:var(--g)]' }
  if (s === 'archived') return { label: 'Archived', dot: 'bg-[color:var(--t3)]' }
  return { label: 'Ready', dot: 'bg-[color:var(--blue)]' }
}

function bulkGenerateButtonLabel(emptyCount: number, totalModules: number): string {
  if (emptyCount <= 0) return 'Generate lessons'
  if (emptyCount === totalModules) return 'Generate all lessons'
  if (emptyCount === 1) return 'Fill 1 module'
  return `Fill all ${emptyCount} modules`
}

function bulkGenerateConfirmMessage(emptyCount: number): string {
  const moduleWord = emptyCount === 1 ? '1 module' : `all ${emptyCount} modules`
  return `This will generate AI lesson content for ${moduleWord}. This may take a few minutes. Continue?`
}

export function LibraryCourseCurriculum({
  courseId,
  hatchEditHref,
  modules,
  onChanged,
}: LibraryCourseCurriculumProps) {
  const sorted = useMemo(
    () => [...modules].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0)),
    [modules],
  )

  const moduleIdsKey = sorted.map((m) => m.id).join(',')
  const initRef = useRef(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [genAfterAdd, setGenAfterAdd] = useState(true)
  const [confirmBulkOpen, setConfirmBulkOpen] = useState(false)

  useEffect(() => {
    if (!confirmBulkOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmBulkOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [confirmBulkOpen])

  useEffect(() => {
    initRef.current = false
    setOpenId(null)
  }, [courseId])

  useEffect(() => {
    if (initRef.current || sorted.length === 0) return
    setOpenId(sorted[0].id)
    initRef.current = true
  }, [moduleIdsKey, sorted])

  const emptyCount = sorted.filter((m) => (m.content_blocks?.length ?? 0) === 0).length
  const lessonTotal = sorted.reduce((n, m) => n + (m.content_blocks?.length ?? 0), 0)

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3500)
  }

  const runGenerate = async (moduleId?: string) => {
    const key = moduleId ?? 'all'
    setBusy(key)
    showToast(moduleId ? 'Generating module…' : 'Generating lesson content for all modules…')
    const start = await generateHatchModuleContent(courseId, moduleId)
    if (start.error) {
      showToast(start.error)
      setBusy(null)
      return
    }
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
    if (error || !module) {
      showToast(error ?? 'Failed to add module')
      setBusy(null)
      return
    }
    setAddOpen(false)
    setNewTitle('')
    setOpenId(module.id)
    onChanged()
    if (genAfterAdd) await runGenerate(module.id)
    else setBusy(null)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">
            Curriculum
          </p>
          <p className="mt-1 text-[13px] text-[color:var(--t2)]">
            <span className="font-medium text-[color:var(--t1)]">{sorted.length}</span> modules ·{' '}
            <span className="font-medium text-[color:var(--t1)]">{lessonTotal}</span> lessons
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[color:var(--s2)] px-3 text-[12px] font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
            onClick={() => setAddOpen((v) => !v)}
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Add module
          </button>
          {emptyCount > 0 ? (
            <button
              type="button"
              disabled={busy !== null}
              title={`Generate AI lesson content for all ${emptyCount} module${emptyCount === 1 ? '' : 's'} that still need lessons.`}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3 text-[12px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              onClick={() => setConfirmBulkOpen(true)}
            >
              {busy === 'all' ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="size-3.5" aria-hidden="true" />
              )}
              {bulkGenerateButtonLabel(emptyCount, sorted.length)}
              Generate lessons for all {emptyCount} module{emptyCount === 1 ? '' : 's'}
            </button>
          ) : null}
          <Link
            href={hatchEditHref}
            title="Use AI to reorder, rename, add, or restructure your course modules."
            aria-label="Edit with Hatch AI — use AI to reorder, rename, add, or restructure your course modules"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold text-[color:var(--blue)] transition-colors hover:bg-[color:var(--bt)]"
          >
            <Sparkles className="size-3.5" aria-hidden="true" />
            Edit with Hatch AI
          </Link>
        </div>
      </div>

      {toast ? (
        <p
          className="rounded-lg bg-[color:var(--bt)] px-4 py-2.5 text-[12px] font-medium text-[color:var(--blue)]"
          role="status"
        >
          {toast}
        </p>
      ) : null}

      {confirmBulkOpen ? (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.55)' }}
          onClick={() => setConfirmBulkOpen(false)}
        >
          <div
            className="w-full max-w-[400px] border p-6"
            style={{
              background: 'var(--s1)',
              borderColor: 'var(--line2)',
              borderRadius: 12,
            }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="bulk-generate-title"
          >
            <div
              className="mx-auto flex size-10 items-center justify-center rounded-full"
              style={{ background: 'var(--bt)' }}
            >
              <Sparkles className="size-5 text-[color:var(--blue)]" aria-hidden />
            </div>
            <h2
              id="bulk-generate-title"
              className="mt-[14px] text-center text-[15px] font-semibold text-[color:var(--t1)]"
            >
              Generate lesson content?
            </h2>
            <p className="mb-[18px] mt-1.5 text-center text-[12px] leading-relaxed text-[color:var(--t3)]">
              {bulkGenerateConfirmMessage(emptyCount)}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                className="flex-1 rounded-[7px] border border-[color:var(--line2)] bg-transparent px-3 py-2 text-[12px] font-medium text-[color:var(--t2)]"
                onClick={() => setConfirmBulkOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy !== null}
                className="flex-1 rounded-[7px] border-0 bg-[color:var(--blue)] px-3 py-2 text-[12px] font-semibold text-white disabled:opacity-50"
                onClick={() => {
                  setConfirmBulkOpen(false)
                  void runGenerate()
                }}
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {addOpen ? (
        <div className="rounded-xl bg-[color:var(--s2)] p-5">
          <p className="text-[13px] font-semibold text-[color:var(--t1)]">New module</p>
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Module title"
            className="mt-3 w-full rounded-lg bg-[color:var(--bg)] px-3.5 py-2.5 text-[14px] text-[color:var(--t1)] outline-none ring-1 ring-[color:var(--line)]/80 placeholder:text-[color:var(--t3)] focus:ring-[color:var(--blue)]/40"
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
              className="inline-flex h-8 items-center rounded-lg bg-[color:var(--blue)] px-4 text-[12px] font-semibold text-white disabled:opacity-50"
              onClick={() => void submitAdd()}
            >
              Create
            </button>
            <button
              type="button"
              className="h-8 px-3 text-[12px] text-[color:var(--t2)] hover:text-[color:var(--t1)]"
              onClick={() => setAddOpen(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {sorted.length === 0 ? (
        <div className="rounded-xl bg-[color:var(--s2)] px-6 py-14 text-center">
          <p className="text-[14px] font-medium text-[color:var(--t1)]">No modules yet</p>
          <p className="mt-1 text-[12px] text-[color:var(--t3)]">Use Add module above to get started.</p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {sorted.map((mod, index) => {
            const open = openId === mod.id
            const blocks = [...(mod.content_blocks ?? [])].sort((a, b) => a.order_index - b.order_index)
            const empty = blocks.length === 0
            const meta = statusMeta(mod, empty)

            return (
              <li
                key={mod.id}
                className={cn(
                  'overflow-hidden rounded-xl transition-[background-color,box-shadow] duration-200',
                  open
                    ? 'bg-[color:var(--s2)] shadow-[0_8px_24px_rgba(0,0,0,0.22)] ring-1 ring-[color:var(--blue)]/25'
                    : 'bg-[color:var(--s2)]/55 hover:bg-[color:var(--s2)]',
                )}
              >
                {/* Module header — open modules use stronger surface + accent */}
                <div
                  className={cn(
                    'flex items-center gap-3 px-4 py-3.5 sm:px-5',
                    open ? 'bg-[color:var(--bt)]/12' : 'bg-transparent',
                  )}
                >
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    onClick={() => setOpenId(open ? null : mod.id)}
                    aria-expanded={open}
                  >
                    <span
                      className={cn(
                        'flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors',
                        open
                          ? 'bg-[color:var(--blue)] text-white'
                          : 'bg-[color:var(--s3)] text-[color:var(--t2)]',
                      )}
                    >
                      {open ? (
                        <ChevronDown className="size-4" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="size-4" aria-hidden="true" />
                      )}
                    </span>

                    <span
                      className={cn(
                        'flex size-7 shrink-0 items-center justify-center rounded-md text-[12px] font-bold tabular-nums',
                        open
                          ? 'bg-[color:var(--blue)]/20 text-[color:var(--blue)]'
                          : 'bg-[color:var(--s3)] text-[color:var(--t3)]',
                      )}
                    >
                      {index + 1}
                    </span>

                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          'block truncate text-[15px] font-semibold leading-snug',
                          open ? 'text-[color:var(--t1)]' : 'text-[color:var(--t2)]',
                        )}
                      >
                        {mod.title}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]">
                        <span className={open ? 'text-[color:var(--t2)]' : 'text-[color:var(--t3)]'}>
                          {empty ? 'No lessons' : `${blocks.length} lessons`}
                        </span>
                        <span className="text-[color:var(--t3)]" aria-hidden="true">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-[color:var(--t3)]">
                          <span className={cn('size-1.5 rounded-full', meta.dot)} aria-hidden="true" />
                          {meta.label}
                        </span>
                        {open ? (
                          <span className="rounded-md bg-[color:var(--blue)]/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--blue)]">
                            Expanded
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </button>

                  <div className="flex shrink-0 items-center gap-2">
                    {(empty || mod.dna_stale) && (
                      <button
                        type="button"
                        disabled={busy !== null}
                        title="Generate lessons"
                        className="inline-flex h-7 items-center gap-1 rounded-lg bg-[color:var(--blue)] px-2.5 text-[11px] font-semibold text-white disabled:opacity-50"
                        onClick={(e) => {
                          e.stopPropagation()
                          void runGenerate(mod.id)
                        }}
                      >
                        {busy === mod.id ? (
                          <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                        ) : (
                          <Wand2 className="size-3" aria-hidden="true" />
                        )}
                        <span className="hidden sm:inline">Generate</span>
                      </button>
                    )}
                    <Link
                      href={libraryModuleEditorHref(mod.id, courseId)}
                      className={cn(
                        'inline-flex h-7 items-center rounded-lg px-2.5 text-[11px] font-medium transition-colors',
                        open
                          ? 'bg-[color:var(--s3)] text-[color:var(--t1)] hover:bg-[color:var(--s4)]'
                          : 'bg-[color:var(--s3)]/80 text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                      )}
                      onClick={(e) => e.stopPropagation()}
                    >
                      Edit
                    </Link>
                  </div>
                </div>

                {open ? (
                  <div className="bg-[color:var(--bg)] px-3 pb-3 pt-1 sm:px-4">
                    {empty ? (
                      <p className="rounded-lg bg-[color:var(--s2)] px-4 py-4 text-[13px] text-[color:var(--t2)]">
                        No lessons yet — use{' '}
                        <button
                          type="button"
                          className="font-semibold text-[color:var(--blue)] hover:underline"
                          onClick={() => void runGenerate(mod.id)}
                        >
                          Generate
                        </button>{' '}
                        to create content.
                      </p>
                    ) : (
                      <>
                        <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">
                          Lessons
                        </p>
                        <ul className="space-y-1">
                          {blocks.map((b, bi) => {
                            const hint = lessonRowHint(b)
                            const lessonHref = libraryLessonDetailHref(courseId, mod.id, b.id)
                            return (
                              <li key={b.id}>
                                <Link
                                  href={lessonHref}
                                  className={cn(
                                    'group flex items-center gap-3 rounded-lg bg-[color:var(--s2)]/90 px-3 py-2.5 transition-all duration-150',
                                    'hover:bg-[color:var(--s3)] hover:shadow-[0_2px_12px_rgba(0,0,0,0.18)]',
                                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
                                    'sm:gap-4 sm:px-4',
                                  )}
                                >
                                  <span className="flex w-6 shrink-0 justify-center text-[12px] font-medium tabular-nums text-[color:var(--t3)] group-hover:text-[color:var(--t2)]">
                                    {bi + 1}
                                  </span>

                                  <div className="grid min-w-0 flex-1 gap-0.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-3">
                                    <div className="min-w-0">
                                      <p className="text-[13px] font-medium leading-snug text-[color:var(--t2)] group-hover:text-[color:var(--t1)]">
                                        {lessonRowTitle(b, bi)}
                                      </p>
                                      {hint ? (
                                        <p className="mt-0.5 line-clamp-1 text-[12px] leading-relaxed text-[color:var(--t3)]">
                                          {hint}
                                        </p>
                                      ) : null}
                                    </div>

                                    <div className="flex shrink-0 items-center gap-2 sm:justify-end">
                                      <span
                                        className={cn(
                                          'rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                                          kindPill(b.block_type),
                                        )}
                                      >
                                        {kindShort(b.block_type)}
                                      </span>
                                      <span className="w-9 text-right text-[11px] tabular-nums text-[color:var(--t3)]">
                                        {blockMinutes(b.block_type)}m
                                      </span>
                                    </div>
                                  </div>

                                  <ChevronRight
                                    className="size-4 shrink-0 text-[color:var(--t3)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[color:var(--blue)]"
                                    aria-hidden="true"
                                  />
                                </Link>
                              </li>
                            )
                          })}
                        </ul>
                      </>
                    )}
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}

      {confirmBulkOpen ? (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-generate-title"
        >
          <button
            type="button"
            aria-label="Cancel"
            className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={() => setConfirmBulkOpen(false)}
          />
          <div className="relative w-full max-w-md rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--bt)]">
                <Sparkles className="size-4 text-[color:var(--blue)]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 id="bulk-generate-title" className="text-[15px] font-semibold text-[color:var(--t1)]">
                  Generate lessons for all {emptyCount} module{emptyCount === 1 ? '' : 's'}?
                </h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[color:var(--t2)]">
                  This will generate AI lesson content for all {emptyCount} module
                  {emptyCount === 1 ? '' : 's'} that still need lessons. This may take a few minutes.
                  Continue?
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="inline-flex h-9 items-center rounded-lg px-3.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
                onClick={() => setConfirmBulkOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-4 text-[13px] font-semibold text-white transition-opacity hover:opacity-90"
                onClick={() => {
                  setConfirmBulkOpen(false)
                  void runGenerate()
                }}
              >
                <Sparkles className="size-3.5" aria-hidden="true" />
                Generate lessons
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
