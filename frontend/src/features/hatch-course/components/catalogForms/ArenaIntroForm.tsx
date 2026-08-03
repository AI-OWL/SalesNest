'use client'

import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { EditorExpandableTextarea } from '../EditorExpandableTextarea'
import { EditorField } from '../EditorField'
import { EditorSaveRow } from '../EditorSaveRow'
import { HairlineField } from '../HairlineField'
import {
  editorDashedAddBtnClass,
  editorFieldLabel,
  editorGhostBtnClass,
  editorInputClass,
  editorNestedCardClass,
  editorTextareaClass,
} from '../adminEditorStyles'
import {
  asString,
  editorHintClass,
  isRecord,
  stableStringify,
  type CatalogBlockFormProps,
} from './catalogFormShared'

type StageRow = { title: string; desc: string }

function parseStages(content: Record<string, unknown>): StageRow[] {
  const raw = content.stages
  if (!Array.isArray(raw)) return []
  return raw.map((item) => {
    const row = isRecord(item) ? item : {}
    return { title: asString(row.title), desc: asString(row.desc) }
  })
}

function buildContent(
  base: Record<string, unknown>,
  title: string,
  body: string,
  footer: string,
  stages: StageRow[],
): Record<string, unknown> {
  const origStages = Array.isArray(base.stages) ? base.stages : []
  const next: Record<string, unknown> = {
    ...base,
    title,
    body,
    stages: stages.map((s, i) => {
      const orig = isRecord(origStages[i]) ? origStages[i] : {}
      return { ...orig, title: s.title, desc: s.desc }
    }),
  }
  if (footer.trim() || ('footer' in base && base.footer != null)) {
    next.footer = footer
  } else {
    delete next.footer
  }
  return next
}

export function ArenaIntroForm({
  blockId,
  content,
  saving,
  saved,
  onSave,
  onDraftChange,
  onDirtyChange,
}: CatalogBlockFormProps) {
  const [title, setTitle] = useState(() => asString(content.title))
  const [body, setBody] = useState(() => asString(content.body))
  const [footer, setFooter] = useState(() => asString(content.footer))
  const [stages, setStages] = useState(() => parseStages(content))

  const draft = useMemo(
    () => buildContent(content, title, body, footer, stages),
    [body, content, footer, stages, title],
  )
  const baseline = useMemo(() => stableStringify(content), [content])

  useEffect(() => {
    setTitle(asString(content.title))
    setBody(asString(content.body))
    setFooter(asString(content.footer))
    setStages(parseStages(content))
    onDirtyChange?.(false)
  }, [blockId, content, onDirtyChange])

  useEffect(() => {
    onDraftChange?.(draft)
    onDirtyChange?.(stableStringify(draft) !== baseline)
  }, [baseline, draft, onDraftChange, onDirtyChange])

  const move = (index: number, dir: -1 | 1) => {
    setStages((prev) => {
      const next = [...prev]
      const target = index + dir
      if (target < 0 || target >= next.length) return prev
      ;[next[index], next[target]] = [next[target]!, next[index]!]
      return next
    })
  }

  return (
    <div className="space-y-4">
      <HairlineField
        label="Title"
        variant="docTitle"
        value={title}
        onChange={setTitle}
        placeholder="Conversation Arena"
      />
      <HairlineField
        label="Body"
        variant="docBody"
        value={body}
        onChange={setBody}
        placeholder="Describe the arena challenge…"
        multiline
      />

      <EditorField
        label="Footer (optional)"
        hint="Not shown in the current learner Arena Intro UI , still stored for catalog / other consumers."
      >
        <EditorExpandableTextarea
          modalTitle="Footer"
          className={editorTextareaClass}
          rows={2}
          value={footer}
          onChange={(e) => setFooter(e.target.value)}
          placeholder="Motivational footer…"
        />
      </EditorField>

      <div className="space-y-2">
        <div>
          <span className={editorFieldLabel}>Stages</span>
          <p className={cn(editorHintClass, 'mt-1')}>
            The current learner Arena Intro UI does not render this list, but it is catalog-required and may be used
            elsewhere (e.g. ArenaFlow copy). Keep it editable.
          </p>
        </div>
        {stages.map((stage, idx) => (
          <div key={idx} className={cn(editorNestedCardClass, 'space-y-2 p-3')}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] text-[color:var(--t3)]">Stage {idx + 1}</span>
              <div className="flex items-center gap-1">
                <button type="button" className={editorGhostBtnClass} onClick={() => move(idx, -1)} disabled={idx === 0}>
                  <ChevronUp className="size-3.5" />
                </button>
                <button
                  type="button"
                  className={editorGhostBtnClass}
                  onClick={() => move(idx, 1)}
                  disabled={idx === stages.length - 1}
                >
                  <ChevronDown className="size-3.5" />
                </button>
                <button
                  type="button"
                  className="rounded-md p-1.5 text-[color:var(--t3)] hover:text-[color:var(--r)]"
                  onClick={() => setStages((prev) => prev.filter((_, i) => i !== idx))}
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>
            <input
              className={editorInputClass}
              value={stage.title}
              onChange={(e) => {
                const titleVal = e.target.value
                setStages((prev) => prev.map((s, i) => (i === idx ? { ...s, title: titleVal } : s)))
              }}
              placeholder="Stage title"
            />
            <EditorExpandableTextarea
              modalTitle="Stage description"
              className={editorTextareaClass}
              rows={2}
              value={stage.desc}
              onChange={(e) => {
                const desc = e.target.value
                setStages((prev) => prev.map((s, i) => (i === idx ? { ...s, desc } : s)))
              }}
              placeholder="Stage description"
            />
          </div>
        ))}
        <button
          type="button"
          className={editorDashedAddBtnClass}
          onClick={() => setStages((prev) => [...prev, { title: '', desc: '' }])}
        >
          <Plus className="mr-1 inline size-3.5" />
          Add stage
        </button>
      </div>

      <EditorSaveRow saving={saving} saved={saved} onSave={() => void onSave(draft)} />
    </div>
  )
}
