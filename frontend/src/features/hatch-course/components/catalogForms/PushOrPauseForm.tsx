'use client'

import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { EditorExpandableTextarea } from '../EditorExpandableTextarea'
import { EditorField } from '../EditorField'
import { EditorSaveRow } from '../EditorSaveRow'
import {
  editorDashedAddBtnClass,
  editorFieldLabel,
  editorGhostBtnClass,
  editorNestedCardClass,
  editorTextareaClass,
} from '../adminEditorStyles'
import {
  PUSH_PAUSE,
  TENSION_LEVELS,
  asString,
  editorSelectClass,
  isPushPause,
  isRecord,
  isTensionLevel,
  stableStringify,
  type CatalogBlockFormProps,
  type PushPauseChoice,
  type TensionLevel,
} from './catalogFormShared'

type ScenarioRow = {
  tension: TensionLevel
  situation: string
  correct: PushPauseChoice
  feedback: string
}

function parseScenarios(content: Record<string, unknown>): ScenarioRow[] {
  const raw = content.scenarios
  if (!Array.isArray(raw) || raw.length === 0) {
    return [{ tension: 'medium', situation: '', correct: 'pause', feedback: '' }]
  }
  return raw.map((item) => {
    const row = isRecord(item) ? item : {}
    return {
      tension: isTensionLevel(row.tension) ? row.tension : 'medium',
      situation: asString(row.situation),
      correct: isPushPause(row.correct) ? row.correct : 'pause',
      feedback: asString(row.feedback),
    }
  })
}

function buildContent(base: Record<string, unknown>, scenarios: ScenarioRow[]): Record<string, unknown> {
  const origList = Array.isArray(base.scenarios) ? base.scenarios : []
  return {
    ...base,
    scenarios: scenarios.map((s, i) => {
      const orig = isRecord(origList[i]) ? origList[i] : {}
      return {
        ...orig,
        tension: s.tension,
        situation: s.situation,
        correct: s.correct,
        feedback: s.feedback,
      }
    }),
  }
}

export function PushOrPauseForm({
  blockId,
  content,
  saving,
  saved,
  onSave,
  onDraftChange,
  onDirtyChange,
}: CatalogBlockFormProps) {
  const [scenarios, setScenarios] = useState(() => parseScenarios(content))
  const draft = useMemo(() => buildContent(content, scenarios), [content, scenarios])
  const baseline = useMemo(() => stableStringify(content), [content])

  useEffect(() => {
    setScenarios(parseScenarios(content))
    onDirtyChange?.(false)
  }, [blockId, content, onDirtyChange])

  useEffect(() => {
    onDraftChange?.(draft)
    onDirtyChange?.(stableStringify(draft) !== baseline)
  }, [baseline, draft, onDraftChange, onDirtyChange])

  const move = (index: number, dir: -1 | 1) => {
    setScenarios((prev) => {
      const next = [...prev]
      const target = index + dir
      if (target < 0 || target >= next.length) return prev
      ;[next[index], next[target]] = [next[target]!, next[index]!]
      return next
    })
  }

  return (
    <div className="space-y-4">
      <p className="text-[12px] leading-relaxed text-[color:var(--t3)]">
        Rapid judgment cards — tension level, situation, and whether the rep should push or pause.
      </p>
      <div className="space-y-3">
        {scenarios.map((row, idx) => (
          <div key={idx} className={cn(editorNestedCardClass, 'space-y-3 p-3')}>
            <div className="flex items-center justify-between gap-2">
              <span className={editorFieldLabel}>Scenario {idx + 1}</span>
              <div className="flex items-center gap-1">
                <button type="button" className={editorGhostBtnClass} onClick={() => move(idx, -1)} disabled={idx === 0}>
                  <ChevronUp className="size-3.5" />
                </button>
                <button
                  type="button"
                  className={editorGhostBtnClass}
                  onClick={() => move(idx, 1)}
                  disabled={idx === scenarios.length - 1}
                >
                  <ChevronDown className="size-3.5" />
                </button>
                <button
                  type="button"
                  className="rounded-md p-1.5 text-[color:var(--t3)] hover:text-[color:var(--r)]"
                  onClick={() => setScenarios((prev) => prev.filter((_, i) => i !== idx))}
                  disabled={scenarios.length <= 1}
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <EditorField label="Tension">
                <select
                  className={editorSelectClass}
                  value={row.tension}
                  onChange={(e) => {
                    const tension = e.target.value as TensionLevel
                    setScenarios((prev) => prev.map((s, i) => (i === idx ? { ...s, tension } : s)))
                  }}
                >
                  {TENSION_LEVELS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </EditorField>

              <EditorField label="Correct choice">
                <div className="flex gap-1 rounded-lg bg-[color:var(--s1)] p-1 ring-1 ring-inset ring-[color:var(--line2)]">
                  {PUSH_PAUSE.map((choice) => (
                    <button
                      key={choice}
                      type="button"
                      className={cn(
                        'flex-1 rounded-md px-3 py-1.5 text-[13px] font-medium capitalize transition-colors',
                        row.correct === choice
                          ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                          : 'text-[color:var(--t2)] hover:bg-[color:var(--s2)]',
                      )}
                      onClick={() =>
                        setScenarios((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, correct: choice } : s)),
                        )
                      }
                    >
                      {choice}
                    </button>
                  ))}
                </div>
              </EditorField>
            </div>

            <EditorField label="Situation">
              <EditorExpandableTextarea
                modalTitle="Situation"
                className={editorTextareaClass}
                rows={2}
                value={row.situation}
                onChange={(e) => {
                  const situation = e.target.value
                  setScenarios((prev) => prev.map((s, i) => (i === idx ? { ...s, situation } : s)))
                }}
                placeholder="What the prospect said or the context…"
              />
            </EditorField>

            <EditorField label="Feedback">
              <EditorExpandableTextarea
                modalTitle="Feedback"
                className={editorTextareaClass}
                rows={2}
                value={row.feedback}
                onChange={(e) => {
                  const feedback = e.target.value
                  setScenarios((prev) => prev.map((s, i) => (i === idx ? { ...s, feedback } : s)))
                }}
                placeholder="Why that choice fits…"
              />
            </EditorField>
          </div>
        ))}
      </div>

      <button
        type="button"
        className={editorDashedAddBtnClass}
        onClick={() =>
          setScenarios((prev) => [
            ...prev,
            { tension: 'medium', situation: '', correct: 'pause', feedback: '' },
          ])
        }
      >
        <Plus className="mr-1 inline size-3.5" />
        Add scenario
      </button>

      <EditorSaveRow saving={saving} saved={saved} onSave={() => void onSave(draft)} />
    </div>
  )
}
