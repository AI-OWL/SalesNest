'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  CHECKPOINT_BLOCK_TO_KIND,
  isCheckpointBlockType,
  type CheckpointBlockType,
} from '@/features/hatch-course-rooms/screenFlow/checkpoints/checkpointTypes'
import { EditorField } from './EditorField'
import { EditorSaveRow } from './EditorSaveRow'
import { HairlineField } from './HairlineField'
import {
  editorDashedAddBtnClass,
  editorGhostBtnClass,
  editorInputClass,
  editorNestedCardClass,
} from './adminEditorStyles'
import { asString, isRecord, stableStringify } from './catalogForms/catalogFormShared'

type CheckpointBlockFormProps = {
  blockId: string
  blockType: string
  content: Record<string, unknown>
  saving: boolean
  saved: boolean
  /** Legacy quiz / inline_quiz blocks: keep feedback fields and quiz-shaped saves. */
  legacyQuiz?: boolean
  minimal?: boolean
  onSave: (content: Record<string, unknown>) => void | Promise<void>
  onDraftChange?: (content: Record<string, unknown>) => void
  onDirtyChange?: (dirty: boolean) => void
}

function unwrapCheckpointContent(
  blockType: string,
  content: Record<string, unknown>,
): Record<string, unknown> {
  let result = { ...content }
  const typed = result[blockType]
  if (isRecord(typed) && Object.keys(result).length <= 2) {
    result = { ...typed }
  }
  for (const wrapKey of ['payload', 'content', 'data'] as const) {
    const wrapped = result[wrapKey]
    if (isRecord(wrapped) && Object.keys(result).length <= 2) {
      result = { ...wrapped }
    }
  }
  const nested = result.payload
  if (isRecord(nested)) {
    const coreKeys = [
      'sentence',
      'question',
      'items',
      'chips',
      'variants',
      'buyerLine',
      'options',
      'prompt',
      'categories',
      'statement',
      'acceptedAnswers',
    ]
    const topHasCore = coreKeys.some((k) => result[k] != null)
    if (!topHasCore) {
      const rest = { ...result }
      delete rest.payload
      result = { ...rest, ...nested }
    }
  }
  return result
}

function asStringList(value: unknown, min = 1): string[] {
  const list = Array.isArray(value)
    ? value.map((item) => (typeof item === 'string' ? item : asString(item)))
    : []
  while (list.length < min) list.push('')
  return list
}

function baseForSave(
  blockType: string,
  content: Record<string, unknown>,
  flat: Record<string, unknown>,
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...content, ...flat }
  for (const key of ['payload', 'data'] as const) {
    if (isRecord(merged[key])) delete merged[key]
  }
  if (isRecord(merged.content)) delete merged.content
  if (isRecord(merged[blockType])) delete merged[blockType]
  return merged
}

function newId(): string {
  return `item-${Math.random().toString(36).slice(2, 9)}`
}

const ZONE_OPTIONS = ['green', 'yellow', 'red'] as const
type Zone = (typeof ZONE_OPTIONS)[number]

function isZone(value: unknown): value is Zone {
  return typeof value === 'string' && (ZONE_OPTIONS as readonly string[]).includes(value.toLowerCase())
}

type TrafficItem = { id: string; text: string; zone: Zone }
type RankItem = { id: string; text: string }

function parseTrafficItems(raw: unknown): TrafficItem[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return [{ id: newId(), text: '', zone: 'green' }]
  }
  return raw.map((item) => {
    const row = isRecord(item) ? item : {}
    return {
      id: asString(row.id) || newId(),
      text: asString(row.text),
      zone: isZone(row.zone) ? (row.zone.toLowerCase() as Zone) : 'green',
    }
  })
}

function parseRankItems(raw: unknown): RankItem[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return [
      { id: newId(), text: '' },
      { id: newId(), text: '' },
    ]
  }
  return raw.map((item) => {
    if (typeof item === 'string') return { id: newId(), text: item }
    const row = isRecord(item) ? item : {}
    return { id: asString(row.id) || newId(), text: asString(row.text) || asString(row.label) || asString(row.title) }
  })
}

function StringListEditor({
  label,
  hint,
  items,
  onChange,
  placeholder,
  min = 1,
}: {
  label: string
  hint?: string
  items: string[]
  onChange: (next: string[]) => void
  placeholder?: string
  min?: number
}) {
  return (
    <EditorField label={label} hint={hint}>
      <div className="space-y-2">
        {items.map((item, idx) => (
          <div key={idx} className="flex items-center gap-2">
            <input
              className={cn(editorInputClass, 'flex-1 rounded-lg bg-[color:var(--s2)] px-3 py-2 ring-1 ring-inset ring-[color:var(--line2)]')}
              value={item}
              onChange={(e) => {
                const next = [...items]
                next[idx] = e.target.value
                onChange(next)
              }}
              placeholder={placeholder ? `${placeholder} ${idx + 1}` : `Item ${idx + 1}`}
            />
            {items.length > min ? (
              <button
                type="button"
                className={editorGhostBtnClass}
                onClick={() => onChange(items.filter((_, i) => i !== idx))}
                aria-label="Remove"
              >
                <Trash2 className="size-3.5" />
              </button>
            ) : null}
          </div>
        ))}
        <button
          type="button"
          className={editorDashedAddBtnClass}
          onClick={() => onChange([...items, ''])}
        >
          <Plus className="mr-1 inline size-3.5" aria-hidden />
          Add
        </button>
      </div>
    </EditorField>
  )
}

function ChoiceListEditor({
  label,
  hint,
  items,
  correct,
  onChangeItems,
  onChangeCorrect,
  minimal,
}: {
  label: string
  hint?: string
  items: string[]
  correct: string
  onChangeItems: (next: string[]) => void
  onChangeCorrect: (next: string) => void
  minimal?: boolean
}) {
  const list = (
    <div className={cn('flex flex-col', minimal ? 'gap-1.5' : 'space-y-2')}>
      {items.map((item, idx) => (
        <div
          key={idx}
          className={cn(
            'flex items-center gap-2',
            !minimal && 'rounded-lg bg-[color:var(--s2)] px-3 py-2',
          )}
        >
          <input
            type="radio"
            name="checkpoint-correct"
            className="h-4 w-4 shrink-0 accent-[color:var(--blue)]"
            checked={correct === item && item.trim().length > 0}
            onChange={() => onChangeCorrect(item)}
          />
          <input
            className={cn(editorInputClass, 'min-w-0 flex-1', minimal && 'border-0 bg-transparent px-0 shadow-none ring-0')}
            value={item}
            onChange={(e) => {
              const next = [...items]
              const prev = next[idx]
              next[idx] = e.target.value
              onChangeItems(next)
              if (correct === prev) onChangeCorrect(e.target.value)
            }}
            placeholder={`Option ${idx + 1}`}
          />
          {items.length > 2 ? (
            <button
              type="button"
              className={editorGhostBtnClass}
              onClick={() => {
                const removed = items[idx]
                const next = items.filter((_, i) => i !== idx)
                onChangeItems(next)
                if (correct === removed) onChangeCorrect(next.find((s) => s.trim()) || '')
              }}
              aria-label="Remove option"
            >
              <Trash2 className="size-3.5" />
            </button>
          ) : null}
        </div>
      ))}
      {!minimal ? (
        <p className="text-sn-xs text-[color:var(--t3)]">Select the correct option with the radio button.</p>
      ) : null}
      <button type="button" className={editorDashedAddBtnClass} onClick={() => onChangeItems([...items, ''])}>
        <Plus className="mr-1 inline size-3.5" aria-hidden />
        Add option
      </button>
    </div>
  )

  if (minimal) return list
  return (
    <EditorField label={label} hint={hint}>
      {list}
    </EditorField>
  )
}

export function CheckpointBlockForm({
  blockId,
  blockType,
  content,
  saving,
  saved,
  legacyQuiz = false,
  minimal = false,
  onSave,
  onDraftChange,
  onDirtyChange,
}: CheckpointBlockFormProps) {
  const type: CheckpointBlockType = isCheckpointBlockType(blockType)
    ? blockType
    : 'checkpoint_fill_blank'

  const flat = useMemo(() => unwrapCheckpointContent(blockType, content), [blockType, content])

  const [sentence, setSentence] = useState(() => asString(flat.sentence))
  const [question, setQuestion] = useState(() => asString(flat.question))
  const [prompt, setPrompt] = useState(() => asString(flat.prompt))
  const [reveal, setReveal] = useState(() => asString(flat.reveal))
  const [buyerLine, setBuyerLine] = useState(() => asString(flat.buyerLine))
  const [greenLabel, setGreenLabel] = useState(() => asString(flat.greenLabel, 'Go'))
  const [yellowLabel, setYellowLabel] = useState(() => asString(flat.yellowLabel, 'Caution'))
  const [redLabel, setRedLabel] = useState(() => asString(flat.redLabel, 'Stop'))
  const [leftLabel, setLeftLabel] = useState(() => asString(flat.leftLabel, 'Too soft'))
  const [rightLabel, setRightLabel] = useState(() => asString(flat.rightLabel, 'Too hard'))
  const [correctMin, setCorrectMin] = useState(() => String(flat.correctMin ?? 40))
  const [correctMax, setCorrectMax] = useState(() => String(flat.correctMax ?? 70))
  const [options, setOptions] = useState(() => asStringList(flat.options, 2))
  const [correct, setCorrect] = useState(() => asString(flat.correct))
  const [correctIndex, setCorrectIndex] = useState(() => {
    const n = typeof flat.correctIndex === 'number' ? flat.correctIndex : Number(flat.correctIndex)
    return n === 1 ? 1 : 0
  })
  const [chips, setChips] = useState(() => asStringList(flat.chips, 3))
  const [variants, setVariants] = useState(() => asStringList(flat.variants, 3))
  const [categories, setCategories] = useState(() => asStringList(flat.categories, 3))
  const [trafficItems, setTrafficItems] = useState(() => parseTrafficItems(flat.items))
  const [rankItems, setRankItems] = useState(() => parseRankItems(flat.items))
  const [statement, setStatement] = useState(() => asString(flat.statement))
  const [trueFalseCorrect, setTrueFalseCorrect] = useState(() => {
    const c = flat.correct
    if (typeof c === 'boolean') return c
    if (typeof c === 'string') {
      const low = c.trim().toLowerCase()
      if (low === 'false' || low === '0' || low === 'no') return false
    }
    return true
  })
  const [acceptedAnswers, setAcceptedAnswers] = useState(() =>
    asStringList(flat.acceptedAnswers, 2),
  )
  const [keywords, setKeywords] = useState(() => asStringList(flat.keywords, 0))
  const [maxLen, setMaxLen] = useState(() => String(flat.maxLen ?? 80))
  const [feedbackRight, setFeedbackRight] = useState(() => asString(flat.feedbackRight))
  const [feedbackWrong, setFeedbackWrong] = useState(() => asString(flat.feedbackWrong))

  const hairline = minimal ? ({ showLabel: false, variant: 'line' as const } as const) : {}

  useEffect(() => {
    const next = unwrapCheckpointContent(blockType, content)
    setSentence(asString(next.sentence))
    setQuestion(asString(next.question))
    setPrompt(asString(next.prompt))
    setReveal(asString(next.reveal))
    setBuyerLine(asString(next.buyerLine))
    setGreenLabel(asString(next.greenLabel, 'Go'))
    setYellowLabel(asString(next.yellowLabel, 'Caution'))
    setRedLabel(asString(next.redLabel, 'Stop'))
    setLeftLabel(asString(next.leftLabel, 'Too soft'))
    setRightLabel(asString(next.rightLabel, 'Too hard'))
    setCorrectMin(String(next.correctMin ?? 40))
    setCorrectMax(String(next.correctMax ?? 70))
    setOptions(asStringList(next.options, 2))
    setCorrect(asString(next.correct))
    const n = typeof next.correctIndex === 'number' ? next.correctIndex : Number(next.correctIndex)
    setCorrectIndex(n === 1 ? 1 : 0)
    setChips(asStringList(next.chips, 3))
    setVariants(asStringList(next.variants, 3))
    setCategories(asStringList(next.categories, 3))
    setTrafficItems(parseTrafficItems(next.items))
    setRankItems(parseRankItems(next.items))
    setStatement(asString(next.statement))
    {
      const c = next.correct
      if (typeof c === 'boolean') setTrueFalseCorrect(c)
      else if (typeof c === 'string') {
        const low = c.trim().toLowerCase()
        setTrueFalseCorrect(!(low === 'false' || low === '0' || low === 'no'))
      } else setTrueFalseCorrect(true)
    }
    setAcceptedAnswers(asStringList(next.acceptedAnswers, 2))
    setKeywords(asStringList(next.keywords, 0))
    setMaxLen(String(next.maxLen ?? 80))
    setFeedbackRight(asString(next.feedbackRight))
    setFeedbackWrong(asString(next.feedbackWrong))
  }, [blockId, blockType, content])

  const draft = useMemo(() => {
    const base = {
      ...baseForSave(blockType, content, flat),
      kind: CHECKPOINT_BLOCK_TO_KIND[type],
    }
    switch (type) {
      case 'checkpoint_fill_blank':
        return {
          ...base,
          sentence,
          options: options.map((s) => s.trim()).filter(Boolean),
          correct: correct.trim(),
        }
      case 'checkpoint_predict_reveal':
        return {
          ...base,
          question,
          options: options.map((s) => s.trim()).filter(Boolean).slice(0, 2),
          correctIndex,
          reveal,
        }
      case 'checkpoint_traffic_light':
        return {
          ...base,
          prompt,
          greenLabel,
          yellowLabel,
          redLabel,
          items: trafficItems.map((item) => ({
            id: item.id,
            text: item.text.trim(),
            zone: item.zone,
          })),
        }
      case 'checkpoint_tune_the_line':
        return {
          ...base,
          leftLabel,
          rightLabel,
          variants: variants.map((s) => s.trim()).filter(Boolean),
          correctMin: Number(correctMin) || 0,
          correctMax: Number(correctMax) || 0,
        }
      case 'checkpoint_build_response':
        return {
          ...base,
          prompt,
          chips: chips.map((s) => s.trim()).filter(Boolean),
        }
      case 'checkpoint_circle_category':
        return {
          ...base,
          buyerLine,
          categories: categories.map((s) => s.trim()).filter(Boolean),
          correct: correct.trim(),
        }
      case 'checkpoint_rank_priority':
        return {
          ...base,
          prompt,
          items: rankItems.map((item) => ({ id: item.id, text: item.text.trim() })),
        }
      case 'checkpoint_mcq':
        return {
          ...base,
          question,
          options: options.map((s) => s.trim()).filter(Boolean),
          correct: correct.trim(),
          ...(legacyQuiz
            ? {
                feedbackRight: feedbackRight.trim(),
                feedbackWrong: feedbackWrong.trim(),
              }
            : {}),
        }
      case 'checkpoint_true_false':
        return {
          ...base,
          statement,
          correct: trueFalseCorrect,
        }
      case 'checkpoint_type_answer':
        return {
          ...base,
          prompt,
          acceptedAnswers: acceptedAnswers.map((s) => s.trim()).filter(Boolean),
          keywords: keywords.map((s) => s.trim()).filter(Boolean),
          maxLen: Number(maxLen) || 80,
        }
      default:
        return base
    }
  }, [
    acceptedAnswers,
    blockType,
    buyerLine,
    categories,
    chips,
    content,
    correct,
    feedbackRight,
    feedbackWrong,
    legacyQuiz,
    correctIndex,
    correctMax,
    correctMin,
    flat,
    greenLabel,
    keywords,
    leftLabel,
    maxLen,
    options,
    prompt,
    question,
    rankItems,
    redLabel,
    reveal,
    rightLabel,
    sentence,
    statement,
    trafficItems,
    trueFalseCorrect,
    type,
    variants,
    yellowLabel,
  ])

  const baselineRef = useRef<string | null>(null)

  useEffect(() => {
    baselineRef.current = null
  }, [blockId, blockType, content])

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
    <div
      className={cn(
        'flex min-h-full flex-1 w-full flex-col',
        minimal ? 'gap-5' : 'space-y-5',
      )}
    >
      {type === 'checkpoint_fill_blank' ? (
        <>
          <HairlineField
            label="Sentence"
            {...hairline}
            value={sentence}
            onChange={setSentence}
            placeholder="When a prospect says they already have a vendor, you should ___."
            multiline
            rows={3}
          />
          {!minimal ? (
            <p className="-mt-3 text-sn-xs leading-relaxed text-[color:var(--t3)]">
              Use a blank like “___” where the learner fills in the word.
            </p>
          ) : null}
          <ChoiceListEditor
            label="Word options"
            items={options}
            correct={correct}
            onChangeItems={setOptions}
            onChangeCorrect={setCorrect}
            minimal={minimal}
          />
        </>
      ) : null}

      {type === 'checkpoint_predict_reveal' ? (
        <>
          <HairlineField
            label="Question"
            value={question}
            onChange={setQuestion}
            placeholder="What will the buyer say next?"
            multiline
            rows={3}
          />
          <EditorField label="Two choices" hint="Select the correct one.">
            <div className="space-y-2">
              {([0, 1] as const).map((idx) => (
                <div key={idx} className="flex items-center gap-2 rounded-lg bg-[color:var(--s2)] px-3 py-2">
                  <input
                    type="radio"
                    name="predict-correct"
                    className="h-4 w-4 accent-[color:var(--blue)]"
                    checked={correctIndex === idx}
                    onChange={() => setCorrectIndex(idx)}
                  />
                  <input
                    className={cn(editorInputClass, 'flex-1')}
                    value={options[idx] ?? ''}
                    onChange={(e) => {
                      const next = [...options]
                      while (next.length < 2) next.push('')
                      next[idx] = e.target.value
                      setOptions(next)
                    }}
                    placeholder={idx === 0 ? 'Choice A' : 'Choice B'}
                  />
                </div>
              ))}
            </div>
          </EditorField>
          <HairlineField
            label="Reveal"
            value={reveal}
            onChange={setReveal}
            placeholder="What actually happened, and why it matters."
            multiline
            rows={3}
          />
        </>
      ) : null}

      {type === 'checkpoint_traffic_light' ? (
        <>
          <HairlineField
            label="Prompt"
            value={prompt}
            onChange={setPrompt}
            placeholder="Sort these signals into go, caution, or stop."
            multiline
            rows={2}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <HairlineField label="Green label" value={greenLabel} onChange={setGreenLabel} placeholder="Go" />
            <HairlineField label="Yellow label" value={yellowLabel} onChange={setYellowLabel} placeholder="Caution" />
            <HairlineField label="Red label" value={redLabel} onChange={setRedLabel} placeholder="Stop" />
          </div>
          <EditorField label="Items" hint="Each item belongs in green, yellow, or red.">
            <div className="space-y-2">
              {trafficItems.map((item, idx) => (
                <div key={item.id} className={cn(editorNestedCardClass, 'flex flex-col gap-2 p-3 sm:flex-row sm:items-center')}>
                  <input
                    className={cn(editorInputClass, 'flex-1')}
                    value={item.text}
                    onChange={(e) => {
                      const next = [...trafficItems]
                      next[idx] = { ...item, text: e.target.value }
                      setTrafficItems(next)
                    }}
                    placeholder="Signal or behavior"
                  />
                  <select
                    className={cn(
                      editorInputClass,
                      'h-9 cursor-pointer rounded-lg bg-[color:var(--s2)] px-3 ring-1 ring-inset ring-[color:var(--line2)] sm:w-32',
                    )}
                    value={item.zone}
                    onChange={(e) => {
                      const next = [...trafficItems]
                      next[idx] = { ...item, zone: e.target.value as Zone }
                      setTrafficItems(next)
                    }}
                  >
                    <option value="green">Green</option>
                    <option value="yellow">Yellow</option>
                    <option value="red">Red</option>
                  </select>
                  {trafficItems.length > 1 ? (
                    <button
                      type="button"
                      className={editorGhostBtnClass}
                      onClick={() => setTrafficItems(trafficItems.filter((_, i) => i !== idx))}
                      aria-label="Remove item"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  ) : null}
                </div>
              ))}
              <button
                type="button"
                className={editorDashedAddBtnClass}
                onClick={() => setTrafficItems([...trafficItems, { id: newId(), text: '', zone: 'green' }])}
              >
                <Plus className="mr-1 inline size-3.5" aria-hidden />
                Add item
              </button>
            </div>
          </EditorField>
        </>
      ) : null}

      {type === 'checkpoint_tune_the_line' ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <HairlineField label="Left label" value={leftLabel} onChange={setLeftLabel} placeholder="Too soft" />
            <HairlineField label="Right label" value={rightLabel} onChange={setRightLabel} placeholder="Too hard" />
          </div>
          <StringListEditor
            label="Line variants"
            hint="One reply that morphs from left pole to right pole. Keep 3–5 lines."
            items={variants}
            onChange={setVariants}
            placeholder="Variant"
            min={2}
          />
          <div className="grid grid-cols-2 gap-3">
            <HairlineField
              label="Correct zone min (0–100)"
              value={correctMin}
              onChange={setCorrectMin}
              placeholder="40"
            />
            <HairlineField
              label="Correct zone max (0–100)"
              value={correctMax}
              onChange={setCorrectMax}
              placeholder="70"
            />
          </div>
        </>
      ) : null}

      {type === 'checkpoint_build_response' ? (
        <>
          <HairlineField
            label="Prompt"
            value={prompt}
            onChange={setPrompt}
            placeholder="Build the response in the right order."
            multiline
            rows={2}
          />
          <StringListEditor
            label="Chips (correct order)"
            hint="Learners will see these shuffled. Enter them in the right order."
            items={chips}
            onChange={setChips}
            placeholder="Chip"
            min={2}
          />
        </>
      ) : null}

      {type === 'checkpoint_circle_category' ? (
        <>
          <HairlineField
            label="Buyer line"
            value={buyerLine}
            onChange={setBuyerLine}
            placeholder="What the buyer just said."
            multiline
            rows={3}
          />
          <ChoiceListEditor
            label="Categories"
            items={categories}
            correct={correct}
            onChangeItems={setCategories}
            onChangeCorrect={setCorrect}
          />
        </>
      ) : null}

      {type === 'checkpoint_rank_priority' ? (
        <>
          <HairlineField
            label="Prompt"
            value={prompt}
            onChange={setPrompt}
            placeholder="Rank these from most to least important."
            multiline
            rows={2}
          />
          <EditorField label="Items" hint="Top to bottom is the correct order.">
            <div className="space-y-2">
              {rankItems.map((item, idx) => (
                <div key={item.id} className="flex items-center gap-2">
                  <span className="w-5 text-sn-xs font-semibold text-[color:var(--t3)]">{idx + 1}</span>
                  <input
                    className={cn(
                      editorInputClass,
                      'flex-1 rounded-lg bg-[color:var(--s2)] px-3 py-2 ring-1 ring-inset ring-[color:var(--line2)]',
                    )}
                    value={item.text}
                    onChange={(e) => {
                      const next = [...rankItems]
                      next[idx] = { ...item, text: e.target.value }
                      setRankItems(next)
                    }}
                    placeholder={`Priority ${idx + 1}`}
                  />
                  {rankItems.length > 2 ? (
                    <button
                      type="button"
                      className={editorGhostBtnClass}
                      onClick={() => setRankItems(rankItems.filter((_, i) => i !== idx))}
                      aria-label="Remove item"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  ) : null}
                </div>
              ))}
              <button
                type="button"
                className={editorDashedAddBtnClass}
                onClick={() => setRankItems([...rankItems, { id: newId(), text: '' }])}
              >
                <Plus className="mr-1 inline size-3.5" aria-hidden />
                Add item
              </button>
            </div>
          </EditorField>
        </>
      ) : null}

      {type === 'checkpoint_mcq' ? (
        <>
          <HairlineField
            label="Question"
            {...hairline}
            value={question}
            onChange={setQuestion}
            placeholder="What should you do first when…?"
            multiline
            rows={3}
          />
          <ChoiceListEditor
            label="Options"
            items={options}
            correct={correct}
            onChangeItems={setOptions}
            onChangeCorrect={setCorrect}
            minimal={minimal}
          />
          {legacyQuiz ? (
            <>
              <HairlineField
                label="Feedback (correct)"
                {...hairline}
                value={feedbackRight}
                onChange={setFeedbackRight}
                placeholder="Shown when correct"
                multiline
                rows={2}
              />
              <HairlineField
                label="Feedback (wrong)"
                {...hairline}
                value={feedbackWrong}
                onChange={setFeedbackWrong}
                placeholder="Shown when wrong"
                multiline
                rows={2}
              />
            </>
          ) : null}
        </>
      ) : null}

      {type === 'checkpoint_true_false' ? (
        <>
          <HairlineField
            label="Statement"
            value={statement}
            onChange={setStatement}
            placeholder="A claim the learner judges as true or false."
            multiline
            rows={3}
          />
          <EditorField label="Correct answer">
            <div className="flex gap-2">
              {([true, false] as const).map((val) => (
                <button
                  key={String(val)}
                  type="button"
                  className={cn(
                    editorGhostBtnClass,
                    'px-4 py-2',
                    trueFalseCorrect === val &&
                      'bg-[color:var(--blue)] text-white ring-[color:var(--blue)]',
                  )}
                  onClick={() => setTrueFalseCorrect(val)}
                >
                  {val ? 'True' : 'False'}
                </button>
              ))}
            </div>
          </EditorField>
        </>
      ) : null}

      {type === 'checkpoint_type_answer' ? (
        <>
          <HairlineField
            label="Prompt"
            value={prompt}
            onChange={setPrompt}
            placeholder="In one short phrase: what comes before proof?"
            multiline
            rows={2}
          />
          <EditorField
            label="Accepted answers"
            hint="Canonical answer plus paraphrases. Graded locally (normalize / fuzzy)."
          >
            <div className="space-y-2">
              {acceptedAnswers.map((ans, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    className={cn(
                      editorInputClass,
                      'flex-1 rounded-lg bg-[color:var(--s2)] px-3 py-2 ring-1 ring-inset ring-[color:var(--line2)]',
                    )}
                    value={ans}
                    onChange={(e) => {
                      const next = [...acceptedAnswers]
                      next[idx] = e.target.value
                      setAcceptedAnswers(next)
                    }}
                    placeholder={idx === 0 ? 'Canonical answer' : `Paraphrase ${idx}`}
                  />
                  {acceptedAnswers.length > 1 ? (
                    <button
                      type="button"
                      className={editorGhostBtnClass}
                      onClick={() => setAcceptedAnswers(acceptedAnswers.filter((_, i) => i !== idx))}
                      aria-label="Remove answer"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  ) : null}
                </div>
              ))}
              <button
                type="button"
                className={editorDashedAddBtnClass}
                onClick={() => setAcceptedAnswers([...acceptedAnswers, ''])}
              >
                <Plus className="mr-1 inline size-3.5" aria-hidden />
                Add paraphrase
              </button>
            </div>
          </EditorField>
          <EditorField label="Keywords (optional)" hint="All must appear in the answer after normalize.">
            <div className="space-y-2">
              {keywords.map((kw, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    className={cn(
                      editorInputClass,
                      'flex-1 rounded-lg bg-[color:var(--s2)] px-3 py-2 ring-1 ring-inset ring-[color:var(--line2)]',
                    )}
                    value={kw}
                    onChange={(e) => {
                      const next = [...keywords]
                      next[idx] = e.target.value
                      setKeywords(next)
                    }}
                    placeholder="keyword"
                  />
                  <button
                    type="button"
                    className={editorGhostBtnClass}
                    onClick={() => setKeywords(keywords.filter((_, i) => i !== idx))}
                    aria-label="Remove keyword"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className={editorDashedAddBtnClass}
                onClick={() => setKeywords([...keywords, ''])}
              >
                <Plus className="mr-1 inline size-3.5" aria-hidden />
                Add keyword
              </button>
            </div>
          </EditorField>
          <HairlineField
            label="Max length"
            value={maxLen}
            onChange={setMaxLen}
            placeholder="80"
          />
        </>
      ) : null}

      <EditorSaveRow saving={saving} saved={saved} onSave={() => void onSave(draft)} minimal={minimal} />
    </div>
  )
}
