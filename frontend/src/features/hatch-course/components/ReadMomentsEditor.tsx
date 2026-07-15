'use client'

import { useLayoutEffect, useRef } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { StandardReadMoment, StandardReadMomentKind } from '@/features/hatch-course-rooms/screenFlow/standardReadTypes'
import {
  docBodyTextareaClass,
  editorDashedAddBtnClass,
  editorGhostBtnClass,
  hairlineInputClass,
} from './adminEditorStyles'

const KINDS: { value: StandardReadMomentKind; label: string }[] = [
  { value: 'point', label: 'Point' },
  { value: 'quote', label: 'Script' },
  { value: 'avoid', label: 'Avoid' },
]

type ReadMomentsEditorProps = {
  moments: StandardReadMoment[]
  onChange: (moments: StandardReadMoment[]) => void
}

function AutoGrowTextarea({
  value,
  onChange,
  placeholder,
  'aria-label': ariaLabel,
  className,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  'aria-label'?: string
  className?: string
}) {
  const ref = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = '0px'
    el.style.height = `${Math.max(120, el.scrollHeight)}px`
  }, [value])

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={ariaLabel}
      rows={3}
      className={cn(docBodyTextareaClass, 'min-h-[7.5rem] overflow-hidden sn-scrollbar-none', className)}
    />
  )
}

export function ReadMomentsEditor({ moments, onChange }: ReadMomentsEditorProps) {
  const update = (index: number, patch: Partial<StandardReadMoment>) => {
    onChange(moments.map((m, i) => (i === index ? { ...m, ...patch } : m)))
  }

  const addSection = () => {
    onChange([...moments, { kind: 'point', text: '' }])
  }

  if (moments.length === 0) {
    return (
      <button
        type="button"
        onClick={addSection}
        className={cn(editorDashedAddBtnClass, 'py-10 text-center text-[15px]')}
      >
        Click to start writing
      </button>
    )
  }

  return (
    <div data-editor-card-group className="space-y-6">
      <ul className="space-y-4">
        {moments.map((moment, index) => (
          <li
            key={index}
            className="space-y-3 rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] p-4 sm:p-5"
          >
            <div className="flex items-center gap-2">
              <span className="text-[12px] font-medium tabular-nums text-[color:var(--t3)]">
                {index + 1}
              </span>
              <div className="inline-flex gap-0.5">
                {KINDS.map((k) => (
                  <button
                    key={k.value}
                    type="button"
                    onClick={() => update(index, { kind: k.value })}
                    className={cn(
                      'rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors',
                      moment.kind === k.value
                        ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                        : 'text-[color:var(--t3)] hover:text-[color:var(--t2)]',
                    )}
                  >
                    {k.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onChange(moments.filter((_, i) => i !== index))}
                className="ml-auto rounded-md p-1 text-[color:var(--t3)] opacity-50 transition-opacity hover:opacity-100 hover:text-[color:var(--r)]"
                aria-label={`Remove section ${index + 1}`}
              >
                <Trash2 className="size-3.5" aria-hidden />
              </button>
            </div>

            {moment.kind !== 'point' ? (
              <input
                className={cn(hairlineInputClass, 'text-[13px] text-[color:var(--t2)]')}
                value={moment.label ?? ''}
                onChange={(e) => update(index, { label: e.target.value || undefined })}
                placeholder={moment.kind === 'quote' ? 'When to use this…' : 'What to avoid…'}
                aria-label="Section label"
              />
            ) : null}

            <AutoGrowTextarea
              value={moment.text}
              onChange={(text) => update(index, { text })}
              placeholder="Write this section…"
              aria-label={`Section ${index + 1} content`}
            />
          </li>
        ))}
      </ul>

      <button type="button" onClick={addSection} className={cn(editorGhostBtnClass, 'text-[color:var(--blue)]')}>
        <Plus className="size-3.5" aria-hidden />
        Add section
      </button>
    </div>
  )
}
