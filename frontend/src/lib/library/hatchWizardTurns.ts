import type { HatchUiKindWire, LibraryHatchWizardOptionWire, LibraryHatchWizardStepResponseWire } from '@/types/companyDna'

export const HATCH_MAX_STEPS = 13

export type HatchPendingUi = {
  headline: string
  subline: string
  question: string
  uiKind: HatchUiKindWire
  options: LibraryHatchWizardOptionWire[]
  minSelections: number
  maxSelections: number
  scaleMax: number
  placeholder: string
  suggestedReplies: string[]
}

export function assistantContentForTranscript(d: LibraryHatchWizardStepResponseWire): string {
  const lines: string[] = []
  if (d.assistant_message?.trim()) lines.push(d.assistant_message.trim())
  const title = (d.headline || d.question || '').trim()
  if (title) lines.push(title)
  if (d.subline?.trim()) lines.push(d.subline.trim())
  if (d.question?.trim() && d.headline?.trim() && d.question.trim() !== d.headline.trim()) {
    lines.push(d.question.trim())
  }
  if (d.options?.length) {
    lines.push(`Choices: ${d.options.map((o) => o.title).join(' | ')}`)
  }
  return lines.join('\n\n') || 'Hatch signal'
}

export function buildPendingUi(d: LibraryHatchWizardStepResponseWire): HatchPendingUi {
  const opts = (d.options ?? []).map((o) => ({
    id: String(o.id || '').trim() || `opt-${o.title}`,
    title: String(o.title || '').trim(),
    subtitle: String(o.subtitle || '').trim(),
    recommended: Boolean(o.recommended),
  }))
  let uiKind: HatchUiKindWire = d.ui_kind ?? 'free_text'
  let minSelections = Math.min(10, Math.max(0, d.min_selections ?? 1))
  let maxSelections = Math.min(10, Math.max(1, d.max_selections ?? 1))

  /** Library coach: chip lists are clearer as “pick any that apply” (up to 5) instead of single-only. */
  if (uiKind === 'single_select' && opts.length >= 2) {
    uiKind = 'multi_select'
    minSelections = 1
    maxSelections = Math.min(5, opts.length)
  }

  return {
    headline: (d.headline || d.question || 'Next signal').trim(),
    subline: (d.subline || '').trim(),
    question: (d.question || d.headline || '').trim(),
    uiKind,
    options: opts,
    minSelections,
    maxSelections,
    scaleMax: Math.min(10, Math.max(3, d.scale_max ?? 5)),
    placeholder: (d.placeholder || 'Your answer…').trim(),
    suggestedReplies: d.suggested_replies ?? [],
  }
}

export function buildUserTurnContent(
  pending: HatchPendingUi,
  selectedIds: string[],
  scaleVal: number | null,
  draft: string,
): string | null {
  const trimmed = draft.trim()
  if (pending.uiKind === 'interstitial') {
    return 'Acknowledged — continue to the next Hatch signal.'
  }
  if (pending.uiKind === 'scale') {
    if (scaleVal != null) return `Readiness signal: ${scaleVal} / ${pending.scaleMax}`
    if (trimmed.length >= 4) return `Readiness note: ${trimmed}`
    return null
  }
  if (pending.uiKind === 'multi_select') {
    const sel = pending.options.filter((o) => selectedIds.includes(o.id))
    const okCount = sel.length >= pending.minSelections && sel.length <= pending.maxSelections
    // Typed answer without using recommended chips counts as the full answer.
    if (trimmed.length >= 4) {
      if (selectedIds.length === 0 || !okCount) return trimmed
      if (okCount) return `Selected (${sel.length}): ${sel.map((s) => s.title).join('; ')} — ${trimmed}`
    }
    if (!okCount) return null
    return `Selected (${sel.length}): ${sel.map((s) => s.title).join('; ')}`
  }
  if (pending.uiKind === 'single_select' || pending.uiKind === 'subtopics') {
    const sel = pending.options.filter((o) => selectedIds.includes(o.id))
    if (trimmed.length >= 4) {
      if (sel.length === 0) return trimmed
      if (sel.length === 1) return `Selected: ${sel[0].title}${sel[0].recommended ? ' (Coach pick)' : ''}. ${trimmed}`
      return trimmed
    }
    if (sel.length !== 1) return null
    return `Selected: ${sel[0].title}${sel[0].recommended ? ' (Coach pick)' : ''}`
  }
  if (trimmed.length >= 4) return trimmed
  return null
}

export const HATCH_BRIEF_PREVIEW = 5

/** Normalize LLM blobs (markdown bullets, newlines, accidental Python/JSON list strings) into short lines. */
export function parseHatchBriefLines(raw: string): string[] {
  const t = (raw || '').trim()
  if (!t) return []
  if (t.startsWith('[') && t.endsWith(']')) {
    const inner = t.slice(1, -1)
    const parts: string[] = []
    const re = /'((?:\\.|[^'])*)'|"((?:\\.|[^"])*)"/g
    let m: RegExpExecArray | null
    while ((m = re.exec(inner)) !== null) {
      const x = (m[1] ?? m[2] ?? '')
        .replace(/\\'/g, "'")
        .replace(/\\"/g, '"')
        .trim()
      if (x) parts.push(x.replace(/\s+/g, ' '))
    }
    if (parts.length >= 2) return parts
  }
  try {
    const j = JSON.parse(t) as unknown
    if (Array.isArray(j)) {
      return j.map((x) => String(x).trim().replace(/\s+/g, ' ')).filter(Boolean)
    }
  } catch {
    /* not JSON */
  }
  const lines = t
    .split(/\n+/)
    .map((l) => l.replace(/^\s*[-*•]\s*/, '').trim())
    .filter(Boolean)
  return [...new Set(lines)]
}
