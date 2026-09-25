'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { EditorSaveRow } from './EditorSaveRow'
import { HairlineField } from './HairlineField'
import { asString, isRecord, stableStringify } from './catalogForms/catalogFormShared'
import { normalizeActivityPayload } from '@/features/hatch-course-rooms/screenFlow/normalizeActivityPayload'

type SoWhatBlockFormProps = {
  blockId: string
  content: Record<string, unknown>
  saving: boolean
  saved: boolean
  onSave: (content: Record<string, unknown>) => void | Promise<void>
  onDraftChange?: (content: Record<string, unknown>) => void
  onDirtyChange?: (dirty: boolean) => void
}

const LADDER = [
  { label: 'Surface prompt', hint: 'Operational — what they gain or avoid in the day to day.' },
  { label: 'Deeper prompt', hint: 'Strategic — what they can do now that they could not before.' },
  { label: 'Core prompt', hint: 'The outcome they would actually pay for.' },
] as const

function flattenForSave(
  content: Record<string, unknown>,
  featurePrompt: string,
  soWhatPrompts: [string, string, string],
): Record<string, unknown> {
  const merged: Record<string, unknown> = {
    ...content,
    featurePrompt,
    soWhatPrompts,
  }
  for (const key of ['payload', 'data', 'screen'] as const) {
    if (isRecord(merged[key])) delete merged[key]
  }
  if (isRecord(merged.content)) delete merged.content
  if (isRecord(merged.activity_so_what)) delete merged.activity_so_what
  return merged
}

function promptsFromPayload(payload: Record<string, unknown>): [string, string, string] {
  const raw = Array.isArray(payload.soWhatPrompts) ? payload.soWhatPrompts : []
  return [
    asString(raw[0]),
    asString(raw[1]),
    asString(raw[2]),
  ]
}

export function SoWhatBlockForm({
  blockId,
  content,
  saving,
  saved,
  onSave,
  onDraftChange,
  onDirtyChange,
}: SoWhatBlockFormProps) {
  const flat = useMemo(
    () => normalizeActivityPayload('activity_so_what', content),
    [content],
  )

  const [featurePrompt, setFeaturePrompt] = useState(() => asString(flat.featurePrompt))
  const [soWhatPrompts, setSoWhatPrompts] = useState(() => promptsFromPayload(flat))

  useEffect(() => {
    const next = normalizeActivityPayload('activity_so_what', content)
    setFeaturePrompt(asString(next.featurePrompt))
    setSoWhatPrompts(promptsFromPayload(next))
  }, [blockId, content])

  const draft = useMemo(
    () => flattenForSave(content, featurePrompt, soWhatPrompts),
    [content, featurePrompt, soWhatPrompts],
  )

  const baselineRef = useRef<string | null>(null)

  useEffect(() => {
    baselineRef.current = null
  }, [blockId, content])

  useEffect(() => {
    const serialized = stableStringify(draft)
    if (baselineRef.current == null) {
      baselineRef.current = serialized
      onDirtyChange?.(false)
    } else {
      onDirtyChange?.(serialized !== baselineRef.current)
    }
    onDraftChange?.(draft)
  }, [draft, onDraftChange, onDirtyChange])

  return (
    <div className="space-y-5">
      <HairlineField
        label="Feature prompt"
        value={featurePrompt}
        onChange={setFeaturePrompt}
        placeholder="Type one feature of your product."
        multiline
        rows={3}
      />
      <p className="-mt-3 text-[12px] leading-relaxed text-[color:var(--t3)]">
        Shown at the top of the drill. Ask the rep to name one real product feature.
      </p>

      {LADDER.map((step, idx) => (
        <HairlineField
          key={step.label}
          label={step.label}
          value={soWhatPrompts[idx]}
          onChange={(value) => {
            const next: [string, string, string] = [
              soWhatPrompts[0],
              soWhatPrompts[1],
              soWhatPrompts[2],
            ]
            next[idx] = value
            setSoWhatPrompts(next)
          }}
          placeholder={`So what… (${step.label.toLowerCase()})`}
          multiline
          rows={2}
        />
      ))}
      <p className="-mt-3 text-[12px] leading-relaxed text-[color:var(--t3)]">
        {LADDER.map((s) => s.hint).join(' ')}
      </p>

      <EditorSaveRow saving={saving} saved={saved} onSave={() => void onSave(draft)} />
    </div>
  )
}
