'use client'

import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Check, RefreshCw } from 'lucide-react'
import {
  getChunk,
  listModules,
  patchModule,
  type CourseModule,
} from '@/features/course-builder/api'
import { cn } from '@/lib/utils'

export function ReviewWorkbench({
  courseId,
  onModules,
}: {
  courseId: string
  onModules?: (modules: CourseModule[]) => void
}) {
  const reduceMotion = useReducedMotion()
  const [modules, setModules] = useState<CourseModule[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [excerpt, setExcerpt] = useState<{ title: string; locator: string; content: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function refresh() {
    const res = await listModules(courseId)
    if (res.error || !res.data) {
      setError(res.error || 'Could not load modules')
      return
    }
    setModules(res.data)
    onModules?.(res.data)
    setActiveId((current) => current || res.data?.[0]?.id || null)
  }

  useEffect(() => {
    void refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId])

  const active = modules.find((module) => module.id === activeId) || modules[0]

  async function approve(module: CourseModule) {
    setBusy(true)
    const res = await patchModule(courseId, module.id, { approval_status: 'approved' })
    setBusy(false)
    if (res.error) setError(res.error)
    else await refresh()
  }

  async function regenerate(module: CourseModule) {
    setBusy(true)
    const res = await patchModule(courseId, module.id, { regenerate: true, extra_queries: [module.title] })
    setBusy(false)
    if (res.error) setError(res.error)
    else await refresh()
  }

  async function openCitation(chunkId: string) {
    const res = await getChunk(courseId, chunkId)
    if (res.data) {
      setExcerpt({ title: res.data.source_title, locator: res.data.locator, content: res.data.content })
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
      <ol className="space-y-1">
        {modules.map((module, index) => (
          <li key={module.id}>
            <button
              type="button"
              onClick={() => setActiveId(module.id)}
              className={cn(
                'flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sn-sm hover:bg-[color:var(--s3)]',
                active?.id === module.id ? 'bg-[color:var(--bt)] text-[color:var(--blue)]' : 'text-[color:var(--t1)]',
              )}
            >
              <span>
                {index + 1}. {module.title}
              </span>
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  module.approval_status === 'approved'
                    ? 'bg-[color:var(--g)]'
                    : module.approval_status === 'needs_edit'
                      ? 'bg-[color:var(--a)]'
                      : 'bg-[color:var(--t3)]',
                )}
              />
            </button>
          </li>
        ))}
      </ol>
      {active ? (
        <motion.div
          key={active.id}
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">{active.title}</h2>
              <p className="mt-1 text-sn-xs text-[color:var(--t3)]">
                Grounding {Math.round(active.grounding_score)}% · {active.approval_status.replace('_', ' ')}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void regenerate(active)}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-[color:var(--line2)] px-3 text-sn-xs font-semibold text-[color:var(--t2)] hover:bg-[color:var(--s3)]"
              >
                <RefreshCw className="size-3.5" />
                Regenerate module
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void approve(active)}
                className="inline-flex h-9 items-center gap-1 rounded-lg bg-[color:var(--blue)] px-3 text-sn-xs font-semibold text-white hover:opacity-90"
              >
                <Check className="size-3.5" />
                Approve
              </button>
            </div>
          </div>
          <section className="mt-4">
            <h3 className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">Talking points</h3>
            <ul className="mt-2 space-y-1.5 text-sn-sm text-[color:var(--t1)]">
              {active.key_talking_points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </section>
          <section className="mt-4">
            <h3 className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">Objection drills</h3>
            <ul className="mt-2 space-y-2">
              {active.objection_drills.map((drill) => (
                <li key={drill.objection} className="rounded-lg bg-[color:var(--s3)] px-3 py-2 text-sn-sm">
                  <p className="font-medium text-[color:var(--t1)]">{drill.objection}</p>
                  <p className="mt-1 text-[color:var(--t2)]">{drill.response}</p>
                </li>
              ))}
            </ul>
          </section>
          <section className="mt-4">
            <h3 className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">Quiz checks</h3>
            <ul className="mt-2 space-y-2 text-sn-sm text-[color:var(--t1)]">
              {active.quiz_items.map((item) => (
                <li key={item.prompt}>{item.prompt}</li>
              ))}
            </ul>
          </section>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {active.citations.map((citation, index) => (
              <button
                key={`${citation.chunk_id}-${index}`}
                type="button"
                onClick={() => void openCitation(citation.chunk_id)}
                className="rounded-md bg-[color:var(--bt)] px-2 py-1 text-sn-xs font-semibold text-[color:var(--blue)] hover:opacity-80"
              >
                [S{index + 1}] {citation.source_title}
              </button>
            ))}
            {active.citations.length === 0 ? (
              <p className="text-sn-xs text-[color:var(--a)]">Missing citations — regenerate or edit before publish.</p>
            ) : null}
          </div>
        </motion.div>
      ) : (
        <p className="text-sn-sm text-[color:var(--t2)]">Generate the course to review modules.</p>
      )}
      <AnimatePresence>
        {excerpt ? (
          <motion.aside
            initial={reduceMotion ? false : { opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 12 }}
            className="fixed inset-y-0 right-0 z-[80] w-full max-w-md border-l border-[color:var(--line2)] bg-[color:var(--s1)] p-5 shadow-xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{excerpt.title}</p>
                <p className="text-sn-xs text-[color:var(--t3)]">{excerpt.locator}</p>
              </div>
              <button type="button" className="text-sn-sm text-[color:var(--t2)]" onClick={() => setExcerpt(null)}>
                Close
              </button>
            </div>
            <p className="mt-4 whitespace-pre-wrap text-sn-sm leading-relaxed text-[color:var(--t2)]">{excerpt.content}</p>
          </motion.aside>
        ) : null}
      </AnimatePresence>
      {error ? <p className="text-sn-sm text-[color:var(--r)]">{error}</p> : null}
    </div>
  )
}
