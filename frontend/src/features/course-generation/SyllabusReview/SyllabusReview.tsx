'use client'

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import type { SyllabusModule, SyllabusOutline } from '@/features/course-generation/types'

export function SyllabusReview({
  outline,
  onChange,
  onApprove,
  busy,
}: {
  outline: SyllabusOutline
  onChange: (next: SyllabusOutline) => void
  onApprove: () => void
  busy?: boolean
}) {
  function update(index: number, patch: Partial<SyllabusModule>) {
    const modules = outline.modules.map((module, i) => (i === index ? { ...module, ...patch } : module))
    onChange({ ...outline, modules })
  }
  function move(index: number, dir: -1 | 1) {
    const next = index + dir
    if (next < 0 || next >= outline.modules.length) return
    const modules = [...outline.modules]
    const [item] = modules.splice(index, 1)
    modules.splice(next, 0, item)
    onChange({ ...outline, modules })
  }
  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <div>
        <h1 className="text-sn-xl font-bold tracking-[-0.03em] text-[color:var(--t1)]">Approve syllabus</h1>
        <p className="mt-1 text-sn-sm text-[color:var(--t2)]">{outline.goal}</p>
      </div>
      <div className="space-y-2">
        {outline.modules.map((module, index) => (
          <div key={module.id} className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
            <div className="flex items-start gap-2">
              <input
                value={module.title}
                onChange={(event) => update(index, { title: event.target.value })}
                className="h-9 flex-1 rounded-md border border-[color:var(--line2)] bg-[color:var(--bg)] px-2 text-sn-sm font-semibold text-[color:var(--t1)]"
              />
              <button type="button" aria-label="Move up" onClick={() => move(index, -1)} className="rounded-md p-2 hover:bg-[color:var(--s3)]">
                <ArrowUp className="size-4" />
              </button>
              <button type="button" aria-label="Move down" onClick={() => move(index, 1)} className="rounded-md p-2 hover:bg-[color:var(--s3)]">
                <ArrowDown className="size-4" />
              </button>
              <button
                type="button"
                aria-label="Delete module"
                onClick={() => onChange({ ...outline, modules: outline.modules.filter((_, i) => i !== index) })}
                className="rounded-md p-2 hover:bg-[color:var(--s3)]"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
            <textarea
              value={module.summary}
              onChange={(event) => update(index, { summary: event.target.value })}
              rows={2}
              className="mt-2 w-full rounded-md border border-[color:var(--line2)] bg-[color:var(--bg)] px-2 py-1.5 text-sn-sm text-[color:var(--t2)]"
            />
            <p className="mt-2 text-sn-xs text-[color:var(--t3)]">{module.planned_media.join(' · ') || 'lesson'}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() =>
            onChange({
              ...outline,
              modules: [
                ...outline.modules,
                {
                  id: `mod-${outline.modules.length + 1}`,
                  title: 'New module',
                  summary: outline.goal,
                  learning_objectives: [outline.goal],
                  planned_media: ['lesson'],
                },
              ],
            })
          }
          className="inline-flex h-10 items-center gap-1 rounded-lg border border-[color:var(--line2)] px-3 text-sn-sm font-semibold text-[color:var(--t2)] hover:bg-[color:var(--s3)]"
        >
          <Plus className="size-4" /> Add module
        </button>
        <button
          type="button"
          disabled={busy || outline.modules.length === 0}
          onClick={onApprove}
          className="h-10 rounded-lg bg-[color:var(--blue)] px-4 text-sn-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          {busy ? 'Starting build…' : 'Approve & Build Full Course'}
        </button>
      </div>
    </div>
  )
}
