'use client'

import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { EditorExpandableTextarea } from '../EditorExpandableTextarea'
import { EditorField } from '../EditorField'
import { EditorSaveRow } from '../EditorSaveRow'
import { HairlineField } from '../HairlineField'
import {
  editorDashedAddBtnClass,
  editorFieldLabel,
  editorInputClass,
  editorNestedCardClass,
  editorTextareaClass,
} from '../adminEditorStyles'
import {
  asBoolean,
  asNumber,
  asString,
  editorSelectClass,
  isRecord,
  stableStringify,
  type CatalogBlockFormProps,
} from './catalogFormShared'

type LineRow = {
  speaker: 'rep' | 'prospect'
  text: string
  t: number
  showSignalPulse: boolean
}

type SignalRow = {
  id: string
  t: number
  label: string
}

function parseLines(content: Record<string, unknown>): LineRow[] {
  const raw = content.lines
  if (!Array.isArray(raw)) return []
  return raw.map((item) => {
    const row = isRecord(item) ? item : {}
    const speaker = row.speaker === 'rep' ? 'rep' : 'prospect'
    return {
      speaker,
      text: asString(row.text),
      t: asNumber(row.t, 0),
      showSignalPulse: asBoolean(row.showSignalPulse, false),
    }
  })
}

function parseSignals(content: Record<string, unknown>): SignalRow[] {
  const raw = content.signals
  if (!Array.isArray(raw)) return []
  return raw.map((item, idx) => {
    const row = isRecord(item) ? item : {}
    return {
      id: asString(row.id, `s${idx + 1}`),
      t: asNumber(row.t, 0),
      label: asString(row.label),
    }
  })
}

function buildContent(
  base: Record<string, unknown>,
  header: {
    prospectName: string
    prospectRole: string
    signalBrief: string
    totalDuration: number
  },
  lines: LineRow[],
  signals: SignalRow[],
): Record<string, unknown> {
  const origLines = Array.isArray(base.lines) ? base.lines : []
  const origSignals = Array.isArray(base.signals) ? base.signals : []
  return {
    ...base,
    prospectName: header.prospectName,
    prospectRole: header.prospectRole,
    signalBrief: header.signalBrief,
    totalDuration: header.totalDuration,
    lines: lines.map((line, i) => {
      const orig = isRecord(origLines[i]) ? origLines[i] : {}
      const next: Record<string, unknown> = {
        ...orig,
        speaker: line.speaker,
        text: line.text,
        t: line.t,
      }
      // Preserve explicit true; omit when false so rows without the key round-trip cleanly.
      if (line.showSignalPulse) next.showSignalPulse = true
      else delete next.showSignalPulse
      return next
    }),
    signals: signals.map((sig, i) => {
      const orig = isRecord(origSignals[i]) ? origSignals[i] : {}
      return {
        ...orig,
        id: sig.id,
        t: sig.t,
        label: sig.label,
      }
    }),
  }
}

export function WireTapForm({
  blockId,
  content,
  saving,
  saved,
  onSave,
  onDraftChange,
  onDirtyChange,
}: CatalogBlockFormProps) {
  const [prospectName, setProspectName] = useState(() => asString(content.prospectName))
  const [prospectRole, setProspectRole] = useState(() => asString(content.prospectRole))
  const [signalBrief, setSignalBrief] = useState(() => asString(content.signalBrief))
  const [totalDuration, setTotalDuration] = useState(() => asNumber(content.totalDuration, 30))
  const [lines, setLines] = useState(() => parseLines(content))
  const [signals, setSignals] = useState(() => parseSignals(content))

  const draft = useMemo(
    () =>
      buildContent(
        content,
        { prospectName, prospectRole, signalBrief, totalDuration },
        lines,
        signals,
      ),
    [content, lines, prospectName, prospectRole, signalBrief, signals, totalDuration],
  )
  const baseline = useMemo(() => stableStringify(content), [content])

  useEffect(() => {
    setProspectName(asString(content.prospectName))
    setProspectRole(asString(content.prospectRole))
    setSignalBrief(asString(content.signalBrief))
    setTotalDuration(asNumber(content.totalDuration, 30))
    setLines(parseLines(content))
    setSignals(parseSignals(content))
    onDirtyChange?.(false)
  }, [blockId, content, onDirtyChange])

  useEffect(() => {
    onDraftChange?.(draft)
    onDirtyChange?.(stableStringify(draft) !== baseline)
  }, [baseline, draft, onDraftChange, onDirtyChange])

  const sortedLineOrder = useMemo(
    () =>
      lines
        .map((line, index) => ({ line, index }))
        .sort((a, b) => a.line.t - b.line.t || a.index - b.index),
    [lines],
  )
  const sortedSignalOrder = useMemo(
    () =>
      signals
        .map((sig, index) => ({ sig, index }))
        .sort((a, b) => a.sig.t - b.sig.t || a.index - b.index),
    [signals],
  )

  return (
    <div className="space-y-5">
      <p className="text-[12px] leading-relaxed text-[color:var(--t3)]">
        Transcript lines and signals are listed in timestamp order so you can align taps with dialogue.
      </p>

      <div className="space-y-3">
        <HairlineField label="Prospect name" value={prospectName} onChange={setProspectName} placeholder="Riley Park" />
        <HairlineField
          label="Prospect role"
          value={prospectRole}
          onChange={setProspectRole}
          placeholder="Director, RevOps · Northwind"
        />
        <EditorField label="Signal brief">
          <EditorExpandableTextarea
            modalTitle="Signal brief"
            className={editorTextareaClass}
            rows={2}
            value={signalBrief}
            onChange={(e) => setSignalBrief(e.target.value)}
            placeholder="What counts as a signal in this clip…"
          />
        </EditorField>
        <EditorField label="Total duration (seconds)">
          <input
            type="number"
            min={1}
            className={cn(editorInputClass, 'max-w-[8rem]')}
            value={totalDuration}
            onChange={(e) => setTotalDuration(Number(e.target.value) || 0)}
          />
        </EditorField>
      </div>

      <div className="space-y-2">
        <span className={editorFieldLabel}>Transcript lines</span>
        {sortedLineOrder.length === 0 ? (
          <p className="text-[13px] text-[color:var(--t3)]">No lines yet.</p>
        ) : null}
        {sortedLineOrder.map(({ line, index }) => (
          <div key={index} className={cn(editorNestedCardClass, 'space-y-2 p-3')}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] text-[color:var(--t3)]">t = {line.t}s</span>
              <button
                type="button"
                className="rounded-md p-1.5 text-[color:var(--t3)] hover:text-[color:var(--r)]"
                onClick={() => setLines((prev) => prev.filter((_, i) => i !== index))}
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="space-y-1">
                <span className="text-[11px] text-[color:var(--t3)]">Speaker</span>
                <select
                  className={editorSelectClass}
                  value={line.speaker}
                  onChange={(e) => {
                    const speaker = e.target.value === 'rep' ? 'rep' : 'prospect'
                    setLines((prev) => prev.map((l, i) => (i === index ? { ...l, speaker } : l)))
                  }}
                >
                  <option value="rep">rep</option>
                  <option value="prospect">prospect</option>
                </select>
              </div>
              <div className="space-y-1">
                <span className="text-[11px] text-[color:var(--t3)]">Timestamp (s)</span>
                <input
                  type="number"
                  min={0}
                  className={editorInputClass}
                  value={line.t}
                  onChange={(e) => {
                    const t = Number(e.target.value) || 0
                    setLines((prev) => prev.map((l, i) => (i === index ? { ...l, t } : l)))
                  }}
                />
              </div>
              <label className="flex items-end gap-2 pb-2 text-[13px] text-[color:var(--t2)]">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[color:var(--blue)]"
                  checked={line.showSignalPulse}
                  onChange={(e) => {
                    const showSignalPulse = e.target.checked
                    setLines((prev) => prev.map((l, i) => (i === index ? { ...l, showSignalPulse } : l)))
                  }}
                />
                Signal pulse
              </label>
            </div>
            <EditorExpandableTextarea
              modalTitle="Line text"
              className={editorTextareaClass}
              rows={2}
              value={line.text}
              onChange={(e) => {
                const text = e.target.value
                setLines((prev) => prev.map((l, i) => (i === index ? { ...l, text } : l)))
              }}
              placeholder="What they say…"
            />
          </div>
        ))}
        <button
          type="button"
          className={editorDashedAddBtnClass}
          onClick={() =>
            setLines((prev) => [
              ...prev,
              { speaker: 'prospect', text: '', t: prev.length ? Math.max(...prev.map((l) => l.t)) + 1 : 0, showSignalPulse: false },
            ])
          }
        >
          <Plus className="mr-1 inline size-3.5" />
          Add line
        </button>
      </div>

      <div className="space-y-2">
        <span className={editorFieldLabel}>Signals</span>
        {sortedSignalOrder.map(({ sig, index }) => (
          <div key={index} className={cn(editorNestedCardClass, 'space-y-2 p-3')}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] text-[color:var(--t3)]">t = {sig.t}s</span>
              <button
                type="button"
                className="rounded-md p-1.5 text-[color:var(--t3)] hover:text-[color:var(--r)]"
                onClick={() => setSignals((prev) => prev.filter((_, i) => i !== index))}
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="space-y-1">
                <span className="text-[11px] text-[color:var(--t3)]">Id</span>
                <input
                  className={editorInputClass}
                  value={sig.id}
                  onChange={(e) => {
                    const id = e.target.value
                    setSignals((prev) => prev.map((s, i) => (i === index ? { ...s, id } : s)))
                  }}
                  placeholder="s1"
                />
              </div>
              <div className="space-y-1">
                <span className="text-[11px] text-[color:var(--t3)]">Timestamp (s)</span>
                <input
                  type="number"
                  min={0}
                  className={editorInputClass}
                  value={sig.t}
                  onChange={(e) => {
                    const t = Number(e.target.value) || 0
                    setSignals((prev) => prev.map((s, i) => (i === index ? { ...s, t } : s)))
                  }}
                />
              </div>
              <div className="space-y-1 sm:col-span-1">
                <span className="text-[11px] text-[color:var(--t3)]">Label</span>
                <input
                  className={editorInputClass}
                  value={sig.label}
                  onChange={(e) => {
                    const label = e.target.value
                    setSignals((prev) => prev.map((s, i) => (i === index ? { ...s, label } : s)))
                  }}
                  placeholder="Pain / urgency"
                />
              </div>
            </div>
          </div>
        ))}
        <button
          type="button"
          className={editorDashedAddBtnClass}
          onClick={() =>
            setSignals((prev) => [
              ...prev,
              {
                id: `s${prev.length + 1}`,
                t: prev.length ? Math.max(...prev.map((s) => s.t)) + 1 : 0,
                label: '',
              },
            ])
          }
        >
          <Plus className="mr-1 inline size-3.5" />
          Add signal
        </button>
      </div>

      <EditorSaveRow saving={saving} saved={saved} onSave={() => void onSave(draft)} />
    </div>
  )
}
