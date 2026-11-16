'use client'

import { useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import {
  CHECKPOINT_BLOCK_TO_KIND,
  isCheckpointBlockType,
  type CheckpointBlockType,
} from '@/features/hatch-course-rooms/screenFlow/checkpoints/checkpointTypes'
import {
  CHECKPOINT_QUESTION_TYPE_LABELS,
  type CheckpointQuestionItem,
  type PostReadCheck,
} from '@/features/hatch-course-rooms/screenFlow/checkpoints/checkpointQuestionContract'
import {
  buildPlaceholderPostReadCheck,
  catalogExampleVariant,
  isValidPostReadCheck,
  POST_READ_CHECK_ITEM_COUNT,
} from '@/features/hatch-course-rooms/screenFlow/checkpoints/postReadCheck'
import { EditorSaveRow } from './EditorSaveRow'
import { HairlineField } from './HairlineField'
import { editorGhostBtnClass, editorInputClass } from './adminEditorStyles'

const TYPE_OPTIONS = Object.keys(CHECKPOINT_BLOCK_TO_KIND) as CheckpointBlockType[]

function emptyItem(index: number, type: CheckpointBlockType = 'checkpoint_fill_blank'): CheckpointQuestionItem {
  const primary = catalogExampleVariant(type)
  return {
    id: `prc-item-${index + 1}`,
    type,
    taughtPoint: '',
    primary,
    alternates: [
      {
        ...catalogExampleVariant(type),
        explanation: 'Related check — revise for this lesson.',
      },
    ],
  } as CheckpointQuestionItem
}

function coerceSession(raw: unknown): PostReadCheck {
  if (isValidPostReadCheck(raw)) return raw
  const placeholder = buildPlaceholderPostReadCheck()
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const items = Array.isArray((raw as { items?: unknown }).items)
      ? ((raw as { items: unknown[] }).items as unknown[])
      : []
    const nextItems: CheckpointQuestionItem[] = []
    for (let i = 0; i < POST_READ_CHECK_ITEM_COUNT; i += 1) {
      const row = items[i]
      if (row && typeof row === 'object' && isCheckpointBlockType(String((row as { type?: string }).type))) {
        const type = (row as { type: CheckpointBlockType }).type
        const taughtPoint =
          typeof (row as { taughtPoint?: string }).taughtPoint === 'string'
            ? (row as { taughtPoint: string }).taughtPoint
            : ''
        const primaryRaw = (row as { primary?: unknown }).primary
        const primary =
          primaryRaw && typeof primaryRaw === 'object'
            ? ({
                ...catalogExampleVariant(type),
                ...(primaryRaw as object),
                explanation:
                  typeof (primaryRaw as { explanation?: string }).explanation === 'string'
                    ? (primaryRaw as { explanation: string }).explanation
                    : 'Explain why the correct answer fits this lesson.',
              } as CheckpointQuestionItem['primary'])
            : catalogExampleVariant(type)
        const altsRaw = Array.isArray((row as { alternates?: unknown }).alternates)
          ? ((row as { alternates: unknown[] }).alternates as unknown[])
          : []
        const alternates = altsRaw
          .filter((a) => a && typeof a === 'object')
          .map((a) => ({
            ...catalogExampleVariant(type),
            ...(a as object),
            explanation:
              typeof (a as { explanation?: string }).explanation === 'string'
                ? (a as { explanation: string }).explanation
                : 'Related take on the same idea.',
          })) as CheckpointQuestionItem['alternates']
        nextItems.push({
          id: typeof (row as { id?: string }).id === 'string' ? (row as { id: string }).id : `prc-item-${i + 1}`,
          type,
          taughtPoint,
          primary,
          alternates: alternates.length ? alternates : emptyItem(i, type).alternates,
        } as CheckpointQuestionItem)
      } else {
        nextItems.push(emptyItem(i))
      }
    }
    return { version: 1, items: nextItems }
  }
  return placeholder
}

export function PostReadCheckEditor({
  value,
  onChange,
  saving,
  saved,
  onSave,
  hideSaveRow = false,
}: {
  value: unknown
  onChange: (next: PostReadCheck) => void
  saving: boolean
  saved: boolean
  onSave: () => void | Promise<void>
  hideSaveRow?: boolean
}) {
  const session = useMemo(() => coerceSession(value), [value])
  const [jsonErrors, setJsonErrors] = useState<Record<number, string | null>>({})

  function updateItem(index: number, patch: Record<string, unknown>) {
    const items = session.items.map((item, i) =>
      i === index ? ({ ...item, ...patch } as CheckpointQuestionItem) : item,
    )
    onChange({ version: 1, items })
  }

  function setType(index: number, type: CheckpointBlockType) {
    const primary = catalogExampleVariant(type)
    updateItem(index, {
      type,
      primary,
      alternates: [
        {
          ...catalogExampleVariant(type),
          explanation: 'Related check — revise for this lesson.',
        },
      ],
    })
  }

  function setPrimaryJson(index: number, text: string) {
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>
      if (!parsed || typeof parsed !== 'object') throw new Error('Expected object')
      const explanation =
        typeof parsed.explanation === 'string' && parsed.explanation.trim()
          ? parsed.explanation
          : 'Explain why the correct answer fits this lesson.'
      updateItem(index, {
        primary: { ...parsed, explanation },
      })
      setJsonErrors((e) => ({ ...e, [index]: null }))
    } catch (err) {
      setJsonErrors((e) => ({
        ...e,
        [index]: err instanceof Error ? err.message : 'Invalid JSON',
      }))
    }
  }

  const valid = isValidPostReadCheck(session)

  return (
    <div className="space-y-5 border-t border-[color:var(--line2)] pt-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sn-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--t2)]">
            Post-read check
          </p>
          <p className="mt-1 text-sm text-[color:var(--t2)]">
            Three questions shown after the learner finishes this lesson. Wrong answers show an
            explanation, then a related alternate.
          </p>
        </div>
        <button
          type="button"
          className={cn(editorGhostBtnClass, 'shrink-0')}
          onClick={() => onChange(buildPlaceholderPostReadCheck())}
        >
          Load placeholder pack
        </button>
      </div>

      {!valid ? (
        <p className="text-sm text-[color:var(--r)]" role="status">
          Need exactly {POST_READ_CHECK_ITEM_COUNT} items, each with a type, explanation, and
          valid primary payload.
        </p>
      ) : null}

      {session.items.map((item, index) => (
        <div
          key={item.id || index}
          className="space-y-3 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-[color:var(--t1)]">Question {index + 1}</p>
            <select
              className={cn(editorInputClass, 'max-w-[14rem]')}
              value={item.type}
              onChange={(e) => setType(index, e.target.value as CheckpointBlockType)}
            >
              {TYPE_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {CHECKPOINT_QUESTION_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>

          <HairlineField
            label="Taught point (optional)"
            value={item.taughtPoint ?? ''}
            onChange={(v) => updateItem(index, { taughtPoint: v })}
            placeholder="Sub point this question checks"
          />

          <HairlineField
            label="Explanation (shown when wrong)"
            value={item.primary.explanation ?? ''}
            onChange={(v) =>
              updateItem(index, {
                primary: { ...item.primary, explanation: v },
              })
            }
            placeholder="Why the correct answer fits"
            multiline
            rows={2}
          />

          <div className="space-y-1.5">
            <p className="text-sn-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
              Primary payload (JSON)
            </p>
            <textarea
              className={cn(editorInputClass, 'min-h-[8rem] font-mono text-sn-xs')}
              defaultValue={JSON.stringify(item.primary, null, 2)}
              key={`${item.id}-${item.type}-primary`}
              onBlur={(e) => setPrimaryJson(index, e.target.value)}
            />
            {jsonErrors[index] ? (
              <p className="text-xs text-[color:var(--r)]">{jsonErrors[index]}</p>
            ) : (
              <p className="text-sn-xs text-[color:var(--t3)]">
                Include type fields plus &quot;explanation&quot;. Blur to apply.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <p className="text-sn-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
              Alternates ({item.alternates?.length ?? 0})
            </p>
            <textarea
              className={cn(editorInputClass, 'min-h-[6rem] font-mono text-sn-xs')}
              defaultValue={JSON.stringify(item.alternates ?? [], null, 2)}
              key={`${item.id}-${item.type}-alts`}
              onBlur={(e) => {
                try {
                  const parsed = JSON.parse(e.target.value) as unknown[]
                  if (!Array.isArray(parsed)) throw new Error('Expected array')
                  updateItem(index, {
                    alternates: parsed,
                  })
                } catch {
                  /* keep prior until valid */
                }
              }}
            />
          </div>
        </div>
      ))}

      {hideSaveRow ? null : (
        <EditorSaveRow saving={saving} saved={saved} onSave={() => void onSave()} />
      )}
    </div>
  )
}
