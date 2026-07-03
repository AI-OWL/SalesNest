'use client'

import { Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { StandardReadMoment, StandardReadMomentKind } from '@/features/hatch-course-rooms/screenFlow/standardReadTypes'
import { EditorField } from './EditorField'
import { editorGhostBtnClass, hairlineInputClass, hairlineTextareaClass } from './adminEditorStyles'

const KINDS: { value: StandardReadMomentKind; label: string }[] = [
  { value: 'point', label: 'Point' },
  { value: 'quote', label: 'Script' },
  { value: 'avoid', label: 'Avoid' },
]

type ReadMomentsEditorProps = {
  moments: StandardReadMoment[]
  onChange: (moments: StandardReadMoment[]) => void
}

export function ReadMomentsEditor({ moments, onChange }: ReadMomentsEditorProps) {
  const update = (index: number, patch: Partial<StandardReadMoment>) => {
    onChange(moments.map((m, i) => (i === index ? { ...m, ...patch } : m)))
  }

  return (
    <div className="space-y-1">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-[13px] font-medium text-[color:var(--t2)]">Content blocks</p>
        <button type="button" onClick={() => onChange([...moments, { kind: 'point', text: '' }])} className={editorGhostBtnClass}>
          <Plus className="size-4" aria-hidden />
          Add
        </button>
      </div>

      {moments.length === 0 ? (
        <p className="py-8 text-center text-[14px] text-[color:var(--t3)]">No content yet. Click Add to write the first block.</p>
      ) : (
        <ul className="divide-y divide-[color:var(--line)]">
          {moments.map((moment, index) => (
            <li key={index} className="space-y-3 py-4 first:pt-0">
              <div className="flex items-center gap-2">
                <div className="inline-flex gap-0.5">
                  {KINDS.map((k) => (
                    <button
                      key={k.value}
                      type="button"
                      onClick={() => update(index, { kind: k.value })}
                      className={cn(
                        'px-2 py-0.5 text-[12px] font-medium transition-colors',
                        moment.kind === k.value
                          ? 'text-[color:var(--t1)] underline decoration-[color:var(--blue)] decoration-2 underline-offset-4'
                          : 'text-[color:var(--t3)] hover:text-[color:var(--t2)]',
                      )}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>
                <span className="text-[12px] tabular-nums text-[color:var(--t3)]">{index + 1}</span>
                <button
                  type="button"
                  onClick={() => onChange(moments.filter((_, i) => i !== index))}
                  className="ml-auto rounded-md p-1.5 text-[color:var(--t3)] hover:bg-[color:var(--s2)] hover:text-[color:var(--r)]"
                  aria-label={`Remove block ${index + 1}`}
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </div>

              {moment.kind !== 'point' ? (
                <EditorField label="Label">
                  <input
                    className={hairlineInputClass}
                    value={moment.label ?? ''}
                    onChange={(e) => update(index, { label: e.target.value || undefined })}
                    placeholder={moment.kind === 'quote' ? 'When to use this script' : 'What to avoid'}
                  />
                </EditorField>
              ) : null}

              <EditorField label="Content">
                <textarea
                  className={hairlineTextareaClass}
                  rows={4}
                  value={moment.text}
                  onChange={(e) => update(index, { text: e.target.value })}
                  placeholder="Write what reps should read or say"
                />
              </EditorField>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
