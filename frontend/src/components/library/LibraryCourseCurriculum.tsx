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
import { libraryModuleEditorHref } from '@/lib/library/moduleEditorHref'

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
    showToast(moduleId ? 'Generating module…' : 'Generating all empty modules…')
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
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[13px] text-[color:var(--t2)]">
          <span className="font-semibold text-[color:var(--t1)]">{sorted.length}</span> modules ·{' '}
          <span className="font-semibold text-[color:var(--t1)]">{lessonTotal}</span> lessons
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="h-8 rounded-lg border border-[color:var(--line2)] px-3 text-[12px] font-medium text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
            onClick={() => setAddOpen((v) => !v)}
          >
            <Plus className="mr-1 inline size-3.5" aria-hidden />
            Add module
          </button>
          {emptyCount > 0 ? (
            <button
              type="button"
              disabled={busy !== null}
              className="h-8 rounded-lg bg-[color:var(--blue)] px-3 text-[12px] font-semibold text-white disabled:opacity-50"
              onClick={() => void runGenerate()}
            >
              {busy === 'all' ? (
                <Loader2 className="mr-1 inline size-3.5 animate-spin" />
              ) : (
                <Sparkles className="mr-1 inline size-3.5" />
              )}
              Generate {emptyCount} empty
            </button>
          ) : null}
          <Link
            href={hatchEditHref}
            className="h-8 rounded-lg px-3 text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
          >
            Hatch editor
          </Link>
        </div>
      </div>

      {toast ? (
        <p className="rounded-lg bg-[color:var(--bt)] px-3 py-2 text-[12px] font-medium text-[color:var(--blue)]">
          {toast}
        </p>
      ) : null}

      {addOpen ? (
        <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] p-4">
          <p className="text-[13px] font-semibold text-[color:var(--t1)]">New module</p>
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Module title"
            className="mt-2 w-full rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] px-3 py-2 text-[14px] outline-none focus:ring-2 focus:ring-[color:var(--blue)]"
          />
          <label className="mt-2 flex items-center gap-2 text-[12px] text-[color:var(--t2)]">
            <input
              type="checkbox"
              checked={genAfterAdd}
              onChange={(e) => setGenAfterAdd(e.target.checked)}
              className="accent-[color:var(--blue)]"
            />
            Generate lessons after create
          </label>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={!newTitle.trim() || busy !== null}
              className="h-8 rounded-lg bg-[color:var(--blue)] px-3 text-[12px] font-semibold text-white disabled:opacity-50"
              onClick={() => void submitAdd()}
            >
              Create
            </button>
            <button
              type="button"
              className="h-8 px-2 text-[12px] text-[color:var(--t2)]"
              onClick={() => setAddOpen(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {/* Module list — flat, one open at a time */}
      <div className="overflow-hidden rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]">
        {sorted.length === 0 ? (
          <p className="px-4 py-10 text-center text-[13px] text-[color:var(--t2)]">No modules yet.</p>
        ) : (
          <ul>
            {sorted.map((mod, index) => {
              const open = openId === mod.id
              const blocks = [...(mod.content_blocks ?? [])].sort(
                (a, b) => a.order_index - b.order_index,
              )
              const empty = blocks.length === 0

              return (
                <li key={mod.id} className="border-b border-[color:var(--line)] last:border-b-0">
                  <div className="flex items-center gap-2 px-3 py-2.5 sm:px-4">
                    <button
                      type="button"
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      onClick={() => setOpenId(open ? null : mod.id)}
                      aria-expanded={open}
                    >
                      {open ? (
                        <ChevronDown className="size-4 shrink-0 text-[color:var(--t3)]" />
                      ) : (
                        <ChevronRight className="size-4 shrink-0 text-[color:var(--t3)]" />
                      )}
                      <span className="flex size-6 shrink-0 items-center justify-center rounded text-[11px] font-bold text-[color:var(--blue)] bg-[color:var(--bt)]">
                        {index + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-medium text-[color:var(--t1)]">
                          {mod.title}
                        </span>
                        <span className="text-[11px] text-[color:var(--t3)]">
                          {empty ? 'No lessons' : `${blocks.length} lessons`} · {mod.status}
                        </span>
                      </span>
                    </button>
                    <div className="flex shrink-0 gap-1">
                      {empty || mod.dna_stale ? (
                        <button
                          type="button"
                          disabled={busy !== null}
                          className="h-7 rounded-md bg-[color:var(--blue)] px-2 text-[10px] font-semibold text-white disabled:opacity-50"
                          onClick={() => void runGenerate(mod.id)}
                        >
                          {busy === mod.id ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <Wand2 className="size-3" />
                          )}
                        </button>
                      ) : null}
                      <Link
                        href={libraryModuleEditorHref(mod.id, courseId)}
                        className="flex h-7 items-center rounded-md border border-[color:var(--line)] px-2 text-[10px] font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)]"
                      >
                        Edit
                      </Link>
                    </div>
                  </div>

                  {open ? (
                    <ul className="border-t border-[color:var(--line)] bg-[color:var(--s1)]">
                      {empty ? (
                        <li className="px-4 py-3 text-[12px] text-[color:var(--t2)]">
                          No lessons yet — use Generate to create content.
                        </li>
                      ) : (
                        blocks.map((b, bi) => (
                          <li
                            key={b.id}
                            className="flex items-center gap-3 border-b border-[color:var(--line)] px-4 py-2 last:border-0"
                          >
                            <span className="w-5 text-[11px] tabular-nums text-[color:var(--t3)]">
                              {bi + 1}
                            </span>
                            <span className="min-w-0 flex-1 truncate text-[13px] text-[color:var(--t1)]">
                              {lessonLabel(b)}
                            </span>
                            <span className="text-[10px] font-medium uppercase text-[color:var(--t3)]">
                              {kindShort(b.block_type)}
                            </span>
                            <span className="w-8 text-right text-[11px] tabular-nums text-[color:var(--t3)]">
                              {blockMinutes(b.block_type)}m
                            </span>
                          </li>
                        ))
                      )}
                    </ul>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
      </div>

    </div>
  )
}
