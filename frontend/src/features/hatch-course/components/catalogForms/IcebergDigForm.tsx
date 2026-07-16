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
  asBoolean,
  asString,
  isRecord,
  stableStringify,
  type CatalogBlockFormProps,
} from './catalogFormShared'

type ProbeLetter = 'A' | 'B' | 'C'
type ProbeRow = { letter: ProbeLetter; text: string; correct: boolean }
type RoundRow = {
  probes: [ProbeRow, ProbeRow, ProbeRow]
  revealedLayerText: string
  nextSurfaceText: string
}

const LETTERS: ProbeLetter[] = ['A', 'B', 'C']

function defaultProbes(): [ProbeRow, ProbeRow, ProbeRow] {
  return [
    { letter: 'A', text: '', correct: false },
    { letter: 'B', text: '', correct: true },
    { letter: 'C', text: '', correct: false },
  ]
}

function parseProbes(raw: unknown): [ProbeRow, ProbeRow, ProbeRow] {
  const defaults = defaultProbes()
  if (!Array.isArray(raw) || raw.length !== 3) return defaults
  return LETTERS.map((letter, idx) => {
    const row = isRecord(raw[idx]) ? raw[idx] : {}
    return {
      letter: (row.letter === 'A' || row.letter === 'B' || row.letter === 'C' ? row.letter : letter) as ProbeLetter,
      text: asString(row.text),
      correct: asBoolean(row.correct, defaults[idx]!.correct),
    }
  }) as [ProbeRow, ProbeRow, ProbeRow]
}

function parseRounds(content: Record<string, unknown>): RoundRow[] {
  const raw = content.rounds
  if (!Array.isArray(raw) || raw.length === 0) {
    return [
      {
        probes: defaultProbes(),
        revealedLayerText: '',
        nextSurfaceText: '',
      },
    ]
  }
  return raw.map((item) => {
    const row = isRecord(item) ? item : {}
    return {
      probes: parseProbes(row.probes),
      revealedLayerText: asString(row.revealedLayerText),
      nextSurfaceText: asString(row.nextSurfaceText),
    }
  })
}

function buildContent(
  base: Record<string, unknown>,
  initialSurface: string,
  rounds: RoundRow[],
): Record<string, unknown> {
  const origRounds = Array.isArray(base.rounds) ? base.rounds : []
  return {
    ...base,
    initialSurface,
    rounds: rounds.map((round, ri) => {
      const orig = isRecord(origRounds[ri]) ? origRounds[ri] : {}
      const origProbes = Array.isArray(orig.probes) ? orig.probes : []
      return {
        ...orig,
        probes: round.probes.map((probe, pi) => {
          const op = isRecord(origProbes[pi]) ? origProbes[pi] : {}
          return {
            ...op,
            letter: probe.letter,
            text: probe.text,
            correct: probe.correct,
          }
        }),
        revealedLayerText: round.revealedLayerText,
        nextSurfaceText: round.nextSurfaceText,
      }
    }),
  }
}

export function IcebergDigForm({
  blockId,
  content,
  saving,
  saved,
  onSave,
  onDraftChange,
  onDirtyChange,
}: CatalogBlockFormProps) {
  const [initialSurface, setInitialSurface] = useState(() => asString(content.initialSurface))
  const [rounds, setRounds] = useState(() => parseRounds(content))

  const draft = useMemo(
    () => buildContent(content, initialSurface, rounds),
    [content, initialSurface, rounds],
  )
  const baseline = useMemo(() => stableStringify(content), [content])

  useEffect(() => {
    setInitialSurface(asString(content.initialSurface))
    setRounds(parseRounds(content))
    onDirtyChange?.(false)
  }, [blockId, content, onDirtyChange])

  useEffect(() => {
    onDraftChange?.(draft)
    onDirtyChange?.(stableStringify(draft) !== baseline)
  }, [baseline, draft, onDraftChange, onDirtyChange])

  const setCorrectProbe = (roundIndex: number, probeIndex: number) => {
    setRounds((prev) =>
      prev.map((r, ri) => {
        if (ri !== roundIndex) return r
        const probes = r.probes.map((p, pi) => ({
          ...p,
          correct: pi === probeIndex,
        })) as [ProbeRow, ProbeRow, ProbeRow]
        return { ...r, probes }
      }),
    )
  }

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
        Surface quote plus three probe layers (A/B/C). Exactly one probe per layer is correct.
      </p>

      <EditorField label="Initial surface quote">
        <EditorExpandableTextarea
          modalTitle="Initial surface"
          className={editorTextareaClass}
          rows={2}
          value={initialSurface}
          onChange={(e) => setInitialSurface(e.target.value)}
          placeholder="First thing the prospect says…"
        />
      </EditorField>

      <div className="space-y-3">
        {rounds.map((round, ri) => (
          <div key={ri} className={cn(editorNestedCardClass, 'space-y-3 p-3')}>
            <div className="flex items-center justify-between gap-2">
              <span className={editorFieldLabel}>Layer {ri + 1}</span>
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

            <div className="space-y-2">
              <span className={editorFieldLabel}>Probes (A / B / C)</span>
              {round.probes.map((probe, pi) => (
                <div
                  key={probe.letter}
                  className="space-y-2 rounded-lg bg-[color:var(--s1)] p-2.5 ring-1 ring-inset ring-[color:var(--line2)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-[color:var(--t1)]">Probe {probe.letter}</span>
                    <label className="flex items-center gap-2 text-[13px] text-[color:var(--t2)]">
                      <input
                        type="radio"
                        name={`iceberg-correct-${ri}`}
                        className="accent-[color:var(--blue)]"
                        checked={probe.correct}
                        onChange={() => setCorrectProbe(ri, pi)}
                      />
                      Correct
                    </label>
                  </div>
                  <EditorExpandableTextarea
                    modalTitle={`Probe ${probe.letter}`}
                    className={editorTextareaClass}
                    rows={2}
                    value={probe.text}
                    onChange={(e) => {
                      const text = e.target.value
                      setRounds((prev) =>
                        prev.map((r, i) => {
                          if (i !== ri) return r
                          const probes = r.probes.map((p, j) =>
                            j === pi ? { ...p, text } : p,
                          ) as [ProbeRow, ProbeRow, ProbeRow]
                          return { ...r, probes }
                        }),
                      )
                    }}
                    placeholder="Probe question / line…"
                  />
                </div>
              ))}
            </div>

            <EditorField label="Revealed layer text">
              <EditorExpandableTextarea
                modalTitle="Revealed layer"
                className={editorTextareaClass}
                rows={2}
                value={round.revealedLayerText}
                onChange={(e) => {
                  const revealedLayerText = e.target.value
                  setRounds((prev) =>
                    prev.map((r, i) => (i === ri ? { ...r, revealedLayerText } : r)),
                  )
                }}
                placeholder="Insight shown after the correct probe…"
              />
            </EditorField>

            <EditorField label="Next surface text">
              <EditorExpandableTextarea
                modalTitle="Next surface"
                className={editorTextareaClass}
                rows={2}
                value={round.nextSurfaceText}
                onChange={(e) => {
                  const nextSurfaceText = e.target.value
                  setRounds((prev) =>
                    prev.map((r, i) => (i === ri ? { ...r, nextSurfaceText } : r)),
                  )
                }}
                placeholder="Updated prospect quote for the next layer…"
              />
            </EditorField>
          </div>
        ))}
      </div>

      <button
        type="button"
        className={editorDashedAddBtnClass}
        onClick={() =>
          setRounds((prev) => [
            ...prev,
            { probes: defaultProbes(), revealedLayerText: '', nextSurfaceText: '' },
          ])
        }
      >
        <Plus className="mr-1 inline size-3.5" />
        Add layer
      </button>

      <EditorSaveRow saving={saving} saved={saved} onSave={() => void onSave(draft)} />
    </div>
  )
}
