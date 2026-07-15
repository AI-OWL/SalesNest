'use client'

import { useLayoutEffect, useRef } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { CompanyExampleCard } from '@/features/hatch-course-rooms/screenFlow/screenFlowTypes'
import { EditorField } from './EditorField'
import {
  editorDashedAddBtnClass,
  editorGhostBtnClass,
  editorInputClass,
  editorTextareaClass,
} from './adminEditorStyles'

type ExampleCardsEditorProps = {
  cards: CompanyExampleCard[]
  onChange: (cards: CompanyExampleCard[]) => void
}

function emptyCard(): CompanyExampleCard {
  return {
    topic: '',
    prospectQuestion: '',
    goodResponse: '',
    goodWhyItems: [],
    badResponse: '',
    badWhyItems: [],
  }
}

function AutoGrowTextarea({
  value,
  onChange,
  placeholder,
  modalTitle: _modalTitle,
  className,
  rows = 3,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  modalTitle?: string
  className?: string
  rows?: number
}) {
  const ref = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = '0px'
    el.style.height = `${Math.max(88, el.scrollHeight)}px`
  }, [value])

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      rows={rows}
      className={cn(editorTextareaClass, 'overflow-hidden', className)}
    />
  )
}

export function ExampleCardsEditor({ cards, onChange }: ExampleCardsEditorProps) {
  const update = (index: number, patch: Partial<CompanyExampleCard>) => {
    onChange(cards.map((c, i) => (i === index ? { ...c, ...patch } : c)))
  }

  const addCard = () => onChange([...cards, emptyCard()])

  if (cards.length === 0) {
    return (
      <button
        type="button"
        onClick={addCard}
        className={cn(editorDashedAddBtnClass, 'py-10 text-center text-[15px]')}
      >
        Click to add the first example
      </button>
    )
  }

  return (
    <div data-editor-card-group className="space-y-1">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-[12px] text-[color:var(--t3)]">
          {cards.length} {cards.length === 1 ? 'example' : 'examples'} — edit inline below
        </p>
        <button type="button" onClick={addCard} className={editorGhostBtnClass}>
          <Plus className="size-3.5" aria-hidden />
          Add
        </button>
      </div>

      <ul className="space-y-4">
        {cards.map((card, index) => (
          <li key={index} className="space-y-3 rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-semibold text-[color:var(--t1)]">
                Example {index + 1}
              </p>
              <button
                type="button"
                onClick={() => onChange(cards.filter((_, i) => i !== index))}
                className="rounded-md p-1.5 text-[color:var(--t3)] transition-colors hover:bg-[color:var(--rt)] hover:text-[color:var(--r)]"
                aria-label={`Remove example ${index + 1}`}
              >
                <Trash2 className="size-3.5" aria-hidden />
              </button>
            </div>

            <EditorField label="Topic">
              <input
                className={cn(editorInputClass, 'rounded-lg bg-[color:var(--s1)] px-3 py-2 ring-1 ring-[color:var(--line)]')}
                value={card.topic ?? ''}
                onChange={(e) => update(index, { topic: e.target.value })}
                placeholder="e.g. Opening pitch"
              />
            </EditorField>

            <EditorField label="Prospect says">
              <input
                className={cn(editorInputClass, 'rounded-lg bg-[color:var(--s1)] px-3 py-2 ring-1 ring-[color:var(--line)]')}
                value={card.prospectQuestion}
                onChange={(e) => update(index, { prospectQuestion: e.target.value })}
                placeholder="What the buyer asks or says"
              />
            </EditorField>

            <div className="grid gap-3 sm:grid-cols-2">
              <EditorField label="Good response">
                <AutoGrowTextarea
                  className="rounded-lg bg-[color:var(--s1)] px-3 py-2 ring-1 ring-[color:var(--line)]"
                  rows={3}
                  value={card.goodResponse}
                  onChange={(v) => update(index, { goodResponse: v })}
                  placeholder="Strong reply…"
                />
              </EditorField>
              <EditorField label="Not this">
                <AutoGrowTextarea
                  className="rounded-lg bg-[color:var(--s1)] px-3 py-2 ring-1 ring-[color:var(--line)]"
                  rows={3}
                  value={card.badResponse}
                  onChange={(v) => update(index, { badResponse: v })}
                  placeholder="Weak reply…"
                />
              </EditorField>
            </div>
          </li>
        ))}
      </ul>

      <button type="button" onClick={addCard} className={cn(editorDashedAddBtnClass, 'mt-3')}>
        + Add example
      </button>
    </div>
  )
}
