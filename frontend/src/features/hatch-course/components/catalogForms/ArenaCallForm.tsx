'use client'

import { useEffect, useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { EditorExpandableTextarea } from '../EditorExpandableTextarea'
import { EditorField } from '../EditorField'
import { EditorSaveRow } from '../EditorSaveRow'
import { HairlineField } from '../HairlineField'
import { editorInputClass, editorTextareaClass } from '../adminEditorStyles'
import {
  asNumber,
  asString,
  stableStringify,
  type CatalogBlockFormProps,
} from './catalogFormShared'

type CallState = {
  stageTitle: string
  prospectName: string
  prospectSubtitle: string
  instruction: string
  voicePlaceholder: string
  timeLimitSeconds: string
  hadProspectName: boolean
  hadProspectSubtitle: boolean
  hadInstruction: boolean
  hadVoicePlaceholder: boolean
  hadTimeLimitSeconds: boolean
}

function parseState(content: Record<string, unknown>): CallState {
  return {
    stageTitle: asString(content.stageTitle),
    prospectName: asString(content.prospectName),
    prospectSubtitle: asString(content.prospectSubtitle),
    instruction: asString(content.instruction),
    voicePlaceholder: asString(content.voicePlaceholder),
    timeLimitSeconds:
      content.timeLimitSeconds == null || content.timeLimitSeconds === ''
        ? ''
        : String(asNumber(content.timeLimitSeconds, 60)),
    hadProspectName: 'prospectName' in content,
    hadProspectSubtitle: 'prospectSubtitle' in content,
    hadInstruction: 'instruction' in content,
    hadVoicePlaceholder: 'voicePlaceholder' in content,
    hadTimeLimitSeconds: 'timeLimitSeconds' in content,
  }
}

function buildContent(base: Record<string, unknown>, state: CallState): Record<string, unknown> {
  const next: Record<string, unknown> = {
    ...base,
    stageTitle: state.stageTitle,
  }

  const setOpt = (key: keyof CallState, hadKey: keyof CallState, asNum = false) => {
    const value = state[key] as string
    const had = state[hadKey] as boolean
    if (value !== '' || had) {
      next[key as string] = asNum ? Number(value) || 0 : value
    } else {
      delete next[key as string]
    }
  }

  setOpt('prospectName', 'hadProspectName')
  setOpt('prospectSubtitle', 'hadProspectSubtitle')
  setOpt('instruction', 'hadInstruction')
  setOpt('voicePlaceholder', 'hadVoicePlaceholder')
  setOpt('timeLimitSeconds', 'hadTimeLimitSeconds', true)

  return next
}

export function ArenaCallForm({
  blockId,
  content,
  saving,
  saved,
  onSave,
  onDraftChange,
  onDirtyChange,
}: CatalogBlockFormProps) {
  const [state, setState] = useState(() => parseState(content))
  const draft = useMemo(() => buildContent(content, state), [content, state])
  const baseline = useMemo(() => stableStringify(content), [content])

  useEffect(() => {
    setState(parseState(content))
    onDirtyChange?.(false)
  }, [blockId, content, onDirtyChange])

  useEffect(() => {
    onDraftChange?.(draft)
    onDirtyChange?.(stableStringify(draft) !== baseline)
  }, [baseline, draft, onDraftChange, onDirtyChange])

  const patch = (partial: Partial<CallState>) => setState((prev) => ({ ...prev, ...partial }))

  return (
    <div className="space-y-4">
      <p className="text-[12px] leading-relaxed text-[color:var(--t3)]">
        Setup screen before a practice voice call. Often runtime-generated in Arena, but editable when stored as a
        block.
      </p>

      <HairlineField
        label="Stage title"
        value={state.stageTitle}
        onChange={(stageTitle) => patch({ stageTitle })}
        placeholder="Stage 2: Discovery Call"
      />
      <HairlineField
        label="Prospect name"
        value={state.prospectName}
        onChange={(prospectName) => patch({ prospectName, hadProspectName: true })}
        placeholder="Rachel Kim"
      />
      <HairlineField
        label="Prospect subtitle"
        value={state.prospectSubtitle}
        onChange={(prospectSubtitle) => patch({ prospectSubtitle, hadProspectSubtitle: true })}
        placeholder="VP Sales · CloudBase"
      />
      <EditorField label="Instruction">
        <EditorExpandableTextarea
          modalTitle="Instruction"
          className={editorTextareaClass}
          rows={3}
          value={state.instruction}
          onChange={(e) => patch({ instruction: e.target.value, hadInstruction: true })}
          placeholder="What the rep should try to accomplish…"
        />
      </EditorField>
      <HairlineField
        label="Voice placeholder"
        value={state.voicePlaceholder}
        onChange={(voicePlaceholder) => patch({ voicePlaceholder, hadVoicePlaceholder: true })}
        placeholder="Optional placeholder copy"
      />
      <EditorField label="Time limit (seconds)">
        <input
          type="number"
          min={0}
          className={cn(editorInputClass, 'max-w-[8rem]')}
          value={state.timeLimitSeconds}
          onChange={(e) => patch({ timeLimitSeconds: e.target.value, hadTimeLimitSeconds: true })}
          placeholder="60"
        />
      </EditorField>

      <EditorSaveRow saving={saving} saved={saved} onSave={() => void onSave(draft)} />
    </div>
  )
}
