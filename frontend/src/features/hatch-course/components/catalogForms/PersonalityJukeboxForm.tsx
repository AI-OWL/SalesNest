'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { EditorExpandableTextarea } from '../EditorExpandableTextarea'
import { EditorField } from '../EditorField'
import { EditorSaveRow } from '../EditorSaveRow'
import {
  editorDashedAddBtnClass,
  editorFieldLabel,
  editorGhostBtnClass,
  editorInputClass,
  editorNestedCardClass,
  editorTextareaClass,
} from '../adminEditorStyles'
import {
  DEFAULT_JUKEBOX_TRACKS,
  PERSONALITY_TYPES,
  asString,
  editorSelectClass,
  isPersonalityType,
  isRecord,
  stableStringify,
  type CatalogBlockFormProps,
  type PersonalityType,
} from './catalogFormShared'

type TrackRow = {
  id: string
  name: string
  vibe: string
  personalityType: PersonalityType
}

type RoundRow = {
  scenario: string
  tracks: TrackRow[]
  correctTrackId: string
  feedback: string
}

function defaultTracks(): TrackRow[] {
  return DEFAULT_JUKEBOX_TRACKS.map((t) => ({ ...t }))
}

function parseTracks(raw: unknown): TrackRow[] {
  if (!Array.isArray(raw) || raw.length !== 4) return defaultTracks()
  return raw.map((item, idx) => {
    const row = isRecord(item) ? item : {}
    const fallback = DEFAULT_JUKEBOX_TRACKS[idx]!
    const personalityType = isPersonalityType(row.personalityType)
      ? row.personalityType
      : fallback.personalityType
    return {
      id: asString(row.id, fallback.id),
      name: asString(row.name, fallback.name),
      vibe: asString(row.vibe, fallback.vibe),
      personalityType,
    }
  })
}

function parseRounds(content: Record<string, unknown>): RoundRow[] {
  const raw = content.rounds
  if (!Array.isArray(raw) || raw.length === 0) {
    return [
      {
        scenario: '',
        tracks: defaultTracks(),
        correctTrackId: 'analytical',
        feedback: '',
      },
    ]
  }
  return raw.map((item) => {
    const row = isRecord(item) ? item : {}
    const tracks = parseTracks(row.tracks)
    const correctTrackId = asString(row.correctTrackId, tracks[0]?.id ?? 'driver')
    return {
      scenario: asString(row.scenario),
      tracks,
      correctTrackId: tracks.some((t) => t.id === correctTrackId) ? correctTrackId : (tracks[0]?.id ?? 'driver'),
      feedback: asString(row.feedback),
    }
  })
}

function buildContent(base: Record<string, unknown>, rounds: RoundRow[]): Record<string, unknown> {
  const origRounds = Array.isArray(base.rounds) ? base.rounds : []
  return {
    ...base,
    rounds: rounds.map((round, ri) => {
      const orig = isRecord(origRounds[ri]) ? origRounds[ri] : {}
      const origTracks = Array.isArray(orig.tracks) ? orig.tracks : []
      return {
        ...orig,
        scenario: round.scenario,
        tracks: round.tracks.map((track, ti) => {
          const ot = isRecord(origTracks[ti]) ? origTracks[ti] : {}
          return {
            ...ot,
            id: track.id,
            name: track.name,
            vibe: track.vibe,
            personalityType: track.personalityType,
          }
        }),
        correctTrackId: round.correctTrackId,
        feedback: round.feedback,
      }
    }),
  }
}

export function PersonalityJukeboxForm({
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

  const updateRound = useCallback((index: number, patch: Partial<RoundRow>) => {
    setRounds((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)))
  }, [])

  const updateTrack = useCallback((roundIndex: number, trackIndex: number, patch: Partial<TrackRow>) => {
    setRounds((prev) =>
      prev.map((r, i) => {
        if (i !== roundIndex) return r
        const tracks = r.tracks.map((t, ti) => {
          if (ti !== trackIndex) return t
          const next = { ...t, ...patch }
          // Keep id in sync with personalityType when personality changes and id matched old type
          if (patch.personalityType && (t.id === t.personalityType || !t.id.trim())) {
            next.id = patch.personalityType
          }
          return next
        })
        let correctTrackId = r.correctTrackId
        if (!tracks.some((t) => t.id === correctTrackId)) {
          correctTrackId = tracks[0]?.id ?? ''
        }
        return { ...r, tracks, correctTrackId }
      }),
    )
  }, [])

  const moveRound = (index: number, dir: -1 | 1) => {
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
        Each round shows a prospect quote and four personality “tracks.” Mark which track is correct.
      </p>
      <div className="space-y-3">
        {rounds.map((round, ri) => (
          <div key={ri} className={cn(editorNestedCardClass, 'space-y-3 p-3')}>
            <div className="flex items-center justify-between gap-2">
              <span className={editorFieldLabel}>Round {ri + 1}</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  className={editorGhostBtnClass}
                  onClick={() => moveRound(ri, -1)}
                  disabled={ri === 0}
                  aria-label="Move round up"
                >
                  <ChevronUp className="size-3.5" />
                </button>
                <button
                  type="button"
                  className={editorGhostBtnClass}
                  onClick={() => moveRound(ri, 1)}
                  disabled={ri === rounds.length - 1}
                  aria-label="Move round down"
                >
                  <ChevronDown className="size-3.5" />
                </button>
                <button
                  type="button"
                  className="rounded-md p-1.5 text-[color:var(--t3)] hover:text-[color:var(--r)]"
                  onClick={() => setRounds((prev) => prev.filter((_, i) => i !== ri))}
                  disabled={rounds.length <= 1}
                  aria-label="Remove round"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>

            <EditorField label="Scenario (prospect quote)">
              <EditorExpandableTextarea
                modalTitle="Scenario"
                className={editorTextareaClass}
                rows={2}
                value={round.scenario}
                onChange={(e) => updateRound(ri, { scenario: e.target.value })}
                placeholder="What the prospect says…"
              />
            </EditorField>

            <div className="space-y-2">
              <span className={editorFieldLabel}>Tracks (exactly 4)</span>
              {round.tracks.map((track, ti) => (
                <div
                  key={ti}
                  className="space-y-2 rounded-lg bg-[color:var(--s1)] p-2.5 ring-1 ring-inset ring-[color:var(--line2)]"
                >
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="space-y-1">
                      <span className="text-[11px] text-[color:var(--t3)]">Id</span>
                      <input
                        className={editorInputClass}
                        value={track.id}
                        onChange={(e) => updateTrack(ri, ti, { id: e.target.value })}
                        placeholder="driver"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[11px] text-[color:var(--t3)]">Personality type</span>
                      <select
                        className={editorSelectClass}
                        value={track.personalityType}
                        onChange={(e) =>
                          updateTrack(ri, ti, {
                            personalityType: e.target.value as PersonalityType,
                          })
                        }
                      >
                        {PERSONALITY_TYPES.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] text-[color:var(--t3)]">Station name</span>
                    <input
                      className={editorInputClass}
                      value={track.name}
                      onChange={(e) => updateTrack(ri, ti, { name: e.target.value })}
                      placeholder="Direct Drive"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] text-[color:var(--t3)]">Vibe</span>
                    <input
                      className={editorInputClass}
                      value={track.vibe}
                      onChange={(e) => updateTrack(ri, ti, { vibe: e.target.value })}
                      placeholder="Fast tempo, outcome first."
                    />
                  </div>
                </div>
              ))}
            </div>

            <EditorField label="Correct track">
              <select
                className={editorSelectClass}
                value={round.correctTrackId}
                onChange={(e) => updateRound(ri, { correctTrackId: e.target.value })}
              >
                {round.tracks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.id} — {t.name || '(unnamed)'}
                  </option>
                ))}
              </select>
            </EditorField>

            <EditorField label="Feedback">
              <EditorExpandableTextarea
                modalTitle="Feedback"
                className={editorTextareaClass}
                rows={2}
                value={round.feedback}
                onChange={(e) => updateRound(ri, { feedback: e.target.value })}
                placeholder="Why that style fits…"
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
            {
              scenario: '',
              tracks: defaultTracks(),
              correctTrackId: 'analytical',
              feedback: '',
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
