'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronDown, ChevronRight, ExternalLink, Loader2, UserPlus } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { authFetch } from '@/lib/api/authFetch'
import { libraryModuleEditorHref } from '@/lib/library/moduleEditorHref'
import { HatchCourseEnrollModal } from '@/components/library/HatchCourseEnrollModal'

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
}

type HatchCourseDetailPayload = {
  id: string
  title: string
  description?: string | null
  status: string
  library_audience?: string | null
  modules: HatchModuleDetail[]
  updated_at?: string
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

type LibraryCourseDetailClientProps = {
  courseId: string
}

export function LibraryCourseDetailClient({ courseId }: LibraryCourseDetailClientProps) {
  const [data, setData] = useState<HatchCourseDetailPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set())
  const [enrollOpen, setEnrollOpen] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setErr(null)
    const res = await authFetch<HatchCourseDetailPayload>(`/api/library/courses/${encodeURIComponent(courseId)}`)
    if (res.error || !res.data) {
      setErr(res.error || 'Could not load course')
      setData(null)
    } else {
      setData(res.data)
      const first = res.data.modules?.[0]?.id
      if (first) setOpenIds(new Set([first]))
    }
    setLoading(false)
  }, [courseId])

  useEffect(() => {
    void load()
  }, [load])

  const sortedMods = useMemo(() => {
    const mods = data?.modules ?? []
    return [...mods].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
  }, [data?.modules])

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

  if (loading) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 bg-[color:var(--bg)] px-7 py-16 text-[color:var(--t2)]">
        <Loader2 className="size-8 animate-spin text-[color:var(--blue)]" aria-hidden />
        <p className="text-[13px]">Loading course…</p>
      </div>
    )
  }

  if (err || !data) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-4 bg-[color:var(--bg)] px-7 py-16">
        <p className="text-center text-[14px] font-medium text-[color:var(--t1)]">{err ?? 'Course not found'}</p>
        <Link href="/library?tab=courses" className="text-[13px] font-semibold text-[color:var(--blue)] hover:underline">
          ← Back to library courses
        </Link>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-[color:var(--bg)]">
      <PageHeader
        className="border-b border-[color:var(--line)] bg-transparent"
        relaxedTitleSpacing
        overline="Course"
        title={data.title || 'Untitled course'}
        description={
          data.description?.trim()
            ? data.description
            : 'Review structure, lessons inside each module, and jump to Hatch to edit blocks or invite reps.'
        }
        backHref="/library?tab=courses"
        backLabel="Back to library"
        actions={
          <>
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3 py-2 text-[12px] font-semibold text-white hover:opacity-95"
              onClick={() => setEnrollOpen(true)}
            >
              <UserPlus className="size-3.5" aria-hidden />
              Assign learners
            </button>
            <Link
              href="/hatch/admin/invite"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--s3)] px-3 py-2 text-[12px] font-semibold text-[color:var(--t1)] ring-1 ring-white/[0.08] hover:bg-[color:var(--bt)]"
            >
              Email invites
            </Link>
            <Link
              href={hatchEdit}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--s3)] px-3 py-2 text-[12px] font-semibold text-[color:var(--t1)] ring-1 ring-white/[0.08] hover:bg-[color:var(--bt)]"
            >
              <ExternalLink className="size-3.5" aria-hidden />
              Edit in Hatch
            </Link>
          </>
        }
      />

      <div className="mx-auto w-full max-w-3xl flex-1 px-7 py-8">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[color:var(--line)] pb-4">
          <div>
            <h2 className="text-lg font-semibold text-[color:var(--t1)]">Course content</h2>
            <p className="mt-1 text-[13px] text-[color:var(--t2)]">
              {sortedMods.length} module{sortedMods.length === 1 ? '' : 's'} · {totalBlocks} lesson
              {totalBlocks === 1 ? '' : 's'}
              {data.updated_at ? ` · Updated ${new Date(data.updated_at).toLocaleDateString()}` : ''}
            </p>
          </div>
          {sortedMods.length > 0 ? (
            <button
              type="button"
              className="text-[13px] font-semibold text-[color:var(--blue)] hover:underline"
              onClick={() => (allOpen ? collapseAll() : expandAll())}
            >
              {allOpen ? 'Collapse all' : 'Expand all modules'}
            </button>
          ) : null}
        </div>

        {sortedMods.length === 0 ? (
          <div className="mt-8 rounded-2xl bg-[color:var(--s2)] px-6 py-10 text-center ring-1 ring-white/[0.06]">
            <p className="text-[14px] font-medium text-[color:var(--t1)]">No modules yet</p>
            <p className="mx-auto mt-2 max-w-[42ch] text-[13px] text-[color:var(--t2)]">
              Add modules in the Hatch course editor. When you return here, the outline updates automatically.
            </p>
            <Link
              href={hatchEdit}
              className="mt-5 inline-flex text-[13px] font-semibold text-[color:var(--blue)] hover:underline"
            >
              Open Hatch editor →
            </Link>
          </div>
        ) : (
          <ul className="mt-4 flex flex-col gap-1">
            {sortedMods.map((mod) => {
              const open = openIds.has(mod.id)
              const blocks = [...(mod.content_blocks ?? [])].sort((a, b) => a.order_index - b.order_index)
              return (
                <li key={mod.id} className="overflow-hidden rounded-xl bg-[color:var(--s2)] ring-1 ring-white/[0.06]">
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 px-4 py-3.5 text-left transition-colors hover:bg-[color:var(--s3)]"
                    onClick={() => toggle(mod.id)}
                    aria-expanded={open}
                  >
                    {open ? (
                      <ChevronDown className="size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
                    ) : (
                      <ChevronRight className="size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-semibold text-[color:var(--t1)]">{mod.title}</span>
                      <span className="mt-0.5 block text-[12px] text-[color:var(--t2)]">
                        {blocks.length} lesson{blocks.length === 1 ? '' : 's'} · {mod.status}
                      </span>
                    </span>
                    <Link
                      href={libraryModuleEditorHref(mod.id)}
                      className="relative z-[1] shrink-0 rounded-lg px-2 py-1 text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
                      onClick={(e) => e.stopPropagation()}
                    >
                      Edit
                    </Link>
                  </button>
                  {open ? (
                    <ul className="border-t border-[color:var(--line)]/80 bg-[color:var(--bg)]/40 px-3 py-2">
                      {blocks.length === 0 ? (
                        <li className="px-3 py-2 text-[12px] text-[color:var(--t3)]">No lessons in this module yet.</li>
                      ) : (
                        blocks.map((b) => (
                          <li
                            key={b.id}
                            className="flex items-start gap-3 rounded-lg px-3 py-2.5 text-[13px] hover:bg-[color:var(--s3)]/80"
                          >
                            <span className="mt-0.5 shrink-0 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                              {blockIconLabel(b.block_type)}
                            </span>
                            <span className="min-w-0 flex-1 text-[color:var(--t1)]">{blockDisplayTitle(b)}</span>
                            <Link
                              href={libraryModuleEditorHref(mod.id)}
                              className="shrink-0 text-[12px] font-medium text-[color:var(--blue)] hover:underline"
                            >
                              Open
                            </Link>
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
