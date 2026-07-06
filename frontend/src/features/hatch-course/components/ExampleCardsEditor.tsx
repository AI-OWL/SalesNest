'use client'

import { Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { CompanyExampleCard } from '@/features/hatch-course-rooms/screenFlow/screenFlowTypes'
import { EditorField } from './EditorField'
import { EditorExpandableTextarea } from './EditorExpandableTextarea'
import {
  editorDashedAddBtnClass,
  editorGhostBtnClass,
  editorInputClass,
  editorNestedCardClass,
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

export function ExampleCardsEditor({ cards, onChange }: ExampleCardsEditorProps) {
  const update = (index: number, patch: Partial<CompanyExampleCard>) => {
    onChange(cards.map((c, i) => (i === index ? { ...c, ...patch } : c)))
  }

  return (
    <div className="space-y-1">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-[13px] font-medium text-[color:var(--t2)]">Examples</p>
        <button type="button" onClick={() => onChange([...cards, emptyCard()])} className={editorGhostBtnClass}>
          <Plus className="size-4" aria-hidden />
          Add
        </button>
      </div>

      {cards.length === 0 ? (
        <button
          type="button"
          onClick={() => onChange([emptyCard()])}
          className={cn(editorDashedAddBtnClass, 'py-8 text-center text-[14px]')}
        >
          No examples yet. Click to add the first one.
        </button>
      ) : (
        <ul className="space-y-3">
          {cards.map((card, index) => (
            <li key={index} className={cn(editorNestedCardClass, 'space-y-4 p-4')}>
              <div className="flex items-center justify-between">
                <p className="text-[14px] font-semibold text-[color:var(--t1)]">Example {index + 1}</p>
                <button
                  type="button"
                  onClick={() => onChange(cards.filter((_, i) => i !== index))}
                  className="rounded-md p-1.5 text-[color:var(--t3)] hover:bg-[color:var(--s2)] hover:text-[color:var(--r)]"
                  aria-label={`Remove example ${index + 1}`}
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </div>

              <EditorField label="Topic">
                <input
                  className={editorInputClass}
                  value={card.topic ?? ''}
                  onChange={(e) => update(index, { topic: e.target.value })}
                  placeholder="e.g. Opening pitch"
                />
              </EditorField>

              <EditorField label="Prospect says">
                <input
                  className={editorInputClass}
                  value={card.prospectQuestion}
                  onChange={(e) => update(index, { prospectQuestion: e.target.value })}
                  placeholder="What the buyer asks or says"
                />
              </EditorField>

              <div className="grid gap-4 sm:grid-cols-2">
                <EditorField label="Good response">
                  <EditorExpandableTextarea
                    className={editorTextareaClass}
                    rows={4}
                    value={card.goodResponse}
                    onChange={(e) => update(index, { goodResponse: e.target.value })}
                    modalTitle="Good response"
                  />
                </EditorField>
                <EditorField label="Not this">
                  <EditorExpandableTextarea
                    className={editorTextareaClass}
                    rows={4}
                    value={card.badResponse}
                    onChange={(e) => update(index, { badResponse: e.target.value })}
                    modalTitle="Not this"
                  />
                </EditorField>
              </div>
            </li>
          ))}
        </ul>
      )}

      {cards.length > 0 ? (
        <button
          type="button"
          onClick={() => onChange([...cards, emptyCard()])}
          className={cn(editorDashedAddBtnClass, 'mt-3')}
        >
          + Add example
        </button>
      ) : null}
    </div>
  )
}
