'use client'

import { Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { StandardReadMoment } from '@/features/hatch-course-rooms/screenFlow/standardReadTypes'
import { editorGhostBtnClass, hairlineInputClass } from './adminEditorStyles'

type ReadMomentsEditorProps = {
  moments: StandardReadMoment[]
  onChange: (moments: StandardReadMoment[]) => void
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
      <button type="button" onClick={addSection} className={editorGhostBtnClass}>
        <Plus className="size-3.5" aria-hidden />
        Section
      </button>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {moments.map((moment, index) => (
        <div
          key={index}
          className={cn(index > 0 && 'border-t border-[color:var(--line)] pt-6')}
        >
          <div className="mb-2 flex items-start gap-2">
            <span className="mt-1 text-sn-xs tabular-nums text-[color:var(--t3)]">{index + 1}</span>
            <div className="min-w-0 flex-1">
              <textarea
                value={moment.text}
                onChange={(e) => update(index, { text: e.target.value })}
                placeholder="Write…"
                aria-label={`Section ${index + 1}`}
                rows={1}
                className={cn(hairlineInputClass, 'min-h-0 resize-none overflow-hidden sn-scrollbar-none')}
                onInput={(e) => {
                  const el = e.currentTarget
                  el.style.height = '0px'
                  el.style.height = `${el.scrollHeight}px`
                }}
                ref={(el) => {
                  if (!el) return
                  el.style.height = '0px'
                  el.style.height = `${el.scrollHeight}px`
                }}
              />
            </div>
            {moments.length > 1 ? (
              <button
                type="button"
                onClick={() => onChange(moments.filter((_, i) => i !== index))}
                className={cn(editorGhostBtnClass, 'shrink-0 text-[color:var(--t3)]')}
                aria-label={`Remove section ${index + 1}`}
              >
                <Trash2 className="size-3.5" aria-hidden />
              </button>
            ) : null}
          </div>
        </div>
      ))}

      <button type="button" onClick={addSection} className={cn(editorGhostBtnClass, 'self-start text-[color:var(--t3)]')}>
        <Plus className="size-3.5" aria-hidden />
        Section
      </button>
    </div>
  )
}