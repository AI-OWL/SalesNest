'use client'

import { useEffect, useMemo, useState } from 'react'
import { EditorExpandableTextarea } from '../EditorExpandableTextarea'
import { EditorField } from '../EditorField'
import { EditorSaveRow } from '../EditorSaveRow'
import { HairlineField } from '../HairlineField'
import { BulletListEditor } from '../BulletListEditor'
import { editorTextareaClass } from '../adminEditorStyles'
import {
  asBoolean,
  asString,
  stableStringify,
  type CatalogBlockFormProps,
} from './catalogFormShared'

type MentorState = {
  stageTitle: string
  debrief: string
  coachOpener: string
  isLastStage: boolean
  prospectName: string
  prospectRole: string
  prospectCompany: string
  quickQuestions: string[]
  hadDebrief: boolean
  hadCoachOpener: boolean
  hadIsLastStage: boolean
  hadProspectName: boolean
  hadProspectRole: boolean
  hadProspectCompany: boolean
  hadQuickQuestions: boolean
}

function parseState(content: Record<string, unknown>): MentorState {
  const qq = Array.isArray(content.quickQuestions)
    ? content.quickQuestions.filter((q): q is string => typeof q === 'string')
    : []
  return {
    stageTitle: asString(content.stageTitle),
    debrief: asString(content.debrief),
    coachOpener: asString(content.coachOpener),
    isLastStage: asBoolean(content.isLastStage, false),
    prospectName: asString(content.prospectName),
    prospectRole: asString(content.prospectRole),
    prospectCompany: asString(content.prospectCompany),
    quickQuestions: qq,
    hadDebrief: 'debrief' in content,
    hadCoachOpener: 'coachOpener' in content,
    hadIsLastStage: 'isLastStage' in content,
    hadProspectName: 'prospectName' in content,
    hadProspectRole: 'prospectRole' in content,
    hadProspectCompany: 'prospectCompany' in content,
    hadQuickQuestions: Array.isArray(content.quickQuestions),
  }
}

function buildContent(base: Record<string, unknown>, state: MentorState): Record<string, unknown> {
  const next: Record<string, unknown> = {
    ...base,
    stageTitle: state.stageTitle,
  }

  const setStr = (key: string, value: string, had: boolean) => {
    if (value !== '' || had) next[key] = value
    else delete next[key]
  }

  setStr('debrief', state.debrief, state.hadDebrief)
  setStr('coachOpener', state.coachOpener, state.hadCoachOpener)
  setStr('prospectName', state.prospectName, state.hadProspectName)
  setStr('prospectRole', state.prospectRole, state.hadProspectRole)
  setStr('prospectCompany', state.prospectCompany, state.hadProspectCompany)

  if (state.hadIsLastStage || state.isLastStage) {
    next.isLastStage = state.isLastStage
  } else {
    delete next.isLastStage
  }

  const cleanedQuestions = state.quickQuestions.map((q) => q.trim()).filter(Boolean)
  if (cleanedQuestions.length > 0 || state.hadQuickQuestions) {
    next.quickQuestions = cleanedQuestions
  } else {
    delete next.quickQuestions
  }

  return next
}

export function ArenaMentorForm({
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

  const patch = (partial: Partial<MentorState>) => setState((prev) => ({ ...prev, ...partial }))

  return (
    <div className="space-y-4">
      <p className="text-[12px] leading-relaxed text-[color:var(--t3)]">
        AI mentor debrief template after a practice call. Runtime grading often fills score fields; edit the opener and
        suggested questions here.
      </p>

      <HairlineField
        label="Stage title"
        value={state.stageTitle}
        onChange={(stageTitle) => patch({ stageTitle })}
        placeholder="Stage 2: Debrief"
      />

      <EditorField label="Coach opener">
        <EditorExpandableTextarea
          modalTitle="Coach opener"
          className={editorTextareaClass}
          rows={2}
          value={state.coachOpener}
          onChange={(e) => patch({ coachOpener: e.target.value, hadCoachOpener: true })}
          placeholder="Good effort. Let’s break down what happened…"
        />
      </EditorField>

      <EditorField label="Debrief (optional)" hint="Fallback opening text if coachOpener is empty.">
        <EditorExpandableTextarea
          modalTitle="Debrief"
          className={editorTextareaClass}
          rows={3}
          value={state.debrief}
          onChange={(e) => patch({ debrief: e.target.value, hadDebrief: true })}
        />
      </EditorField>

      <label className="flex items-center gap-2 text-[13px] text-[color:var(--t2)]">
        <input
          type="checkbox"
          className="h-4 w-4 accent-[color:var(--blue)]"
          checked={state.isLastStage}
          onChange={(e) => patch({ isLastStage: e.target.checked, hadIsLastStage: true })}
        />
        Last stage
      </label>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <HairlineField
          label="Prospect name"
          value={state.prospectName}
          onChange={(prospectName) => patch({ prospectName, hadProspectName: true })}
        />
        <HairlineField
          label="Prospect role"
          value={state.prospectRole}
          onChange={(prospectRole) => patch({ prospectRole, hadProspectRole: true })}
        />
        <HairlineField
          label="Prospect company"
          value={state.prospectCompany}
          onChange={(prospectCompany) => patch({ prospectCompany, hadProspectCompany: true })}
        />
      </div>

      <BulletListEditor
        label="Quick questions"
        items={state.quickQuestions.length ? state.quickQuestions : ['']}
        onChange={(quickQuestions) => patch({ quickQuestions, hadQuickQuestions: true })}
        placeholder="What should I have asked differently?"
      />

      <EditorSaveRow saving={saving} saved={saved} onSave={() => void onSave(draft)} />
    </div>
  )
}
