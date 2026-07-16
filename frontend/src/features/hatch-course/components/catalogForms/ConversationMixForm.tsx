'use client'

import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { EditorField } from '../EditorField'
import { EditorSaveRow } from '../EditorSaveRow'
import {
  editorDashedAddBtnClass,
  editorFieldLabel,
  editorGhostBtnClass,
  editorInputClass,
  editorNestedCardClass,
} from '../adminEditorStyles'
import {
  CONVERSATION_MOVE_IDS,
  MOVE_ID_LABELS,
  PERSONALITY_TYPES,
  asString,
  editorSelectClass,
  isConversationMoveId,
  isPersonalityType,
  isRecord,
  stableStringify,
  type CatalogBlockFormProps,
  type ConversationMoveId,
  type PersonalityType,
} from './catalogFormShared'

type RoundRow = {
  personality: PersonalityType
  prospectName: string
  role: string
  cues: [string, string, string]
  correctItemIds: ConversationMoveId[]
  optionIds: ConversationMoveId[]
  /** Whether optionIds existed on the original row (for omit-vs-empty round-trip). */
  hadOptionIds: boolean
}

function parseMoveIds(raw: unknown, max: number): ConversationMoveId[] {
  if (!Array.isArray(raw)) return []
  const out: ConversationMoveId[] = []
  for (const id of raw) {
    if (isConversationMoveId(id) && !out.includes(id)) out.push(id)
    if (out.length >= max) break
  }
  return out
}

function parseRounds(content: Record<string, unknown>): RoundRow[] {
  const raw = content.rounds
  if (!Array.isArray(raw) || raw.length === 0) {
    return [
      {
        personality: 'analytical',
        prospectName: '',
        role: '',
        cues: ['', '', ''],
        correctItemIds: [],
        optionIds: [],
        hadOptionIds: false,
      },
    ]
  }
  return raw.map((item) => {
    const row = isRecord(item) ? item : {}
    const cuesRaw = Array.isArray(row.cues) ? row.cues : []
    const cues: [string, string, string] = [
      asString(cuesRaw[0]),
      asString(cuesRaw[1]),
      asString(cuesRaw[2]),
    ]
    return {
      personality: isPersonalityType(row.personality) ? row.personality : 'analytical',
      prospectName: asString(row.prospectName),
      role: asString(row.role),
      cues,
      correctItemIds: parseMoveIds(row.correctItemIds, 3),
      optionIds: parseMoveIds(row.optionIds, 6),
      hadOptionIds: Array.isArray(row.optionIds),
    }
  })
}

function buildContent(base: Record<string, unknown>, rounds: RoundRow[]): Record<string, unknown> {
  const origRounds = Array.isArray(base.rounds) ? base.rounds : []
  return {
    ...base,
    rounds: rounds.map((round, ri) => {
      const orig = isRecord(origRounds[ri]) ? origRounds[ri] : {}
      const next: Record<string, unknown> = {
        ...orig,
        personality: round.personality,
        prospectName: round.prospectName,
        role: round.role,
        cues: [...round.cues],
        correctItemIds: [...round.correctItemIds],
      }
      if (round.optionIds.length > 0 || round.hadOptionIds) {
        next.optionIds = [...round.optionIds]
      } else {
        delete next.optionIds
      }
      return next
    }),
  }
}

function MoveMultiSelect({
  label,
  hint,
  selected,
  max,
  onChange,
}: {
  label: string
  hint?: string
  selected: ConversationMoveId[]
  max: number
  onChange: (ids: ConversationMoveId[]) => void
}) {
  const toggle = (id: ConversationMoveId) => {
    if (selected.includes(id)) {
      onChange(selected.filter((x) => x !== id))
      return
    }
    if (selected.length >= max) return
    onChange([...selected, id])
  }

  return (
    <EditorField label={`${label} (${selected.length}/${max})`} hint={hint}>
      <div className="flex flex-wrap gap-1.5">
        {CONVERSATION_MOVE_IDS.map((id) => {
          const active = selected.includes(id)
          const disabled = !active && selected.length >= max
          return (
            <button
              key={id}
              type="button"
              disabled={disabled}
              onClick={() => toggle(id)}
              className={cn(
                'rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition-colors',
                active
                  ? 'bg-[color:var(--bt)] text-[color:var(--blue)] ring-1 ring-[color:var(--bb)]'
                  : 'bg-[color:var(--s1)] text-[color:var(--t2)] ring-1 ring-[color:var(--line2)] hover:bg-[color:var(--s2)]',
                disabled && 'opacity-40',
              )}
              title={id}
            >
              {MOVE_ID_LABELS[id]}
            </button>
          )
        })}
      </div>
    </EditorField>
  )
}

export function ConversationMixForm({
  blockId,
  content,
  saving,
  saved,
  onSave,
  onDraftChange,
  onDirtyChange,
}: CatalogBlockFormProps) {
  const [rounds, setRounds] = useState(() => parseRounds(content))
  const draft = useMemo(() => buildContent(content, rounds), [content, rounds])
  const baseline = useMemo(() => stableStringify(content), [content])

  useEffect(() => {
    setRounds(parseRounds(content))
    onDirtyChange?.(false)
  }, [blockId, content, onDirtyChange])

  useEffect(() => {
    onDraftChange?.(draft)
    onDirtyChange?.(stableStringify(draft) !== baseline)
  }, [baseline, draft, onDraftChange, onDirtyChange])

  const move = (index: number, dir: -1 | 1) => {
    setRounds((prev) => {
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
        Per buyer personality, pick exactly three correct opening moves (and optionally up to six shown options) from
        the fixed move vocabulary.
      </p>

      <div className="space-y-3">
        {rounds.map((round, ri) => (
          <div key={ri} className={cn(editorNestedCardClass, 'space-y-3 p-3')}>
            <div className="flex items-center justify-between gap-2">
              <span className={editorFieldLabel}>Round {ri + 1}</span>
              <div className="flex items-center gap-1">
                <button type="button" className={editorGhostBtnClass} onClick={() => move(ri, -1)} disabled={ri === 0}>
                  <ChevronUp className="size-3.5" />
                </button>
                <button
                  type="button"
                  className={editorGhostBtnClass}
                  onClick={() => move(ri, 1)}
                  disabled={ri === rounds.length - 1}
                >
                  <ChevronDown className="size-3.5" />
                </button>
                <button
                  type="button"
                  className="rounded-md p-1.5 text-[color:var(--t3)] hover:text-[color:var(--r)]"
                  onClick={() => setRounds((prev) => prev.filter((_, i) => i !== ri))}
                  disabled={rounds.length <= 1}
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <EditorField label="Personality">
                <select
                  className={editorSelectClass}
                  value={round.personality}
                  onChange={(e) => {
                    const personality = e.target.value as PersonalityType
                    setRounds((prev) => prev.map((r, i) => (i === ri ? { ...r, personality } : r)))
                  }}
                >
                  {PERSONALITY_TYPES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </EditorField>
              <EditorField label="Prospect name">
                <input
                  className={editorInputClass}
                  value={round.prospectName}
                  onChange={(e) => {
                    const prospectName = e.target.value
                    setRounds((prev) => prev.map((r, i) => (i === ri ? { ...r, prospectName } : r)))
                  }}
                  placeholder="Jordan Lee"
                />
              </EditorField>
              <EditorField label="Role">
                <input
                  className={editorInputClass}
                  value={round.role}
                  onChange={(e) => {
                    const role = e.target.value
                    setRounds((prev) => prev.map((r, i) => (i === ri ? { ...r, role } : r)))
                  }}
                  placeholder="VP Marketing · Lumen Apps"
                />
              </EditorField>
            </div>

            <div className="space-y-2">
              <span className={editorFieldLabel}>Cues (exactly 3)</span>
              {round.cues.map((cue, ci) => (
                <input
                  key={ci}
                  className={editorInputClass}
                  value={cue}
                  onChange={(e) => {
                    const value = e.target.value
                    setRounds((prev) =>
                      prev.map((r, i) => {
                        if (i !== ri) return r
                        const cues = [...r.cues] as [string, string, string]
                        cues[ci] = value
                        return { ...r, cues }
                      }),
                    )
                  }}
                  placeholder={`Cue ${ci + 1}`}
                />
              ))}
            </div>

            <MoveMultiSelect
              label="Correct move ids"
              hint="Pick exactly three correct moves."
              selected={round.correctItemIds}
              max={3}
              onChange={(correctItemIds) =>
                setRounds((prev) => prev.map((r, i) => (i === ri ? { ...r, correctItemIds } : r)))
              }
            />

            <MoveMultiSelect
              label="Option ids (optional)"
              hint="Up to six moves shown to the learner. Should include all correct ids."
              selected={round.optionIds}
              max={6}
              onChange={(optionIds) =>
                setRounds((prev) =>
                  prev.map((r, i) =>
                    i === ri ? { ...r, optionIds, hadOptionIds: r.hadOptionIds || optionIds.length > 0 } : r,
                  ),
                )
              }
            />
          </div>
        ))}
      </div>

      <button
        type="button"
        className={editorDashedAddBtnClass}
        onClick={() =>
          setRounds((prev) => [
            ...prev,
            {
              personality: 'analytical',
              prospectName: '',
              role: '',
              cues: ['', '', ''],
              correctItemIds: [],
              optionIds: [],
              hadOptionIds: false,
            },
          ])
        }
      >
        <Plus className="mr-1 inline size-3.5" />
        Add round
      </button>

      <EditorSaveRow saving={saving} saved={saved} onSave={() => void onSave(draft)} />
    </div>
  )
}
