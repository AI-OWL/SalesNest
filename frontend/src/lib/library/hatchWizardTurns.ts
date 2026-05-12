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

/** Collapse near-duplicate lines (model often repeats headline as question). */
function dedupeAssistantLines(parts: string[]): string {
  const out: string[] = []
  for (const raw of parts) {
    const t = raw.trim()
    if (!t) continue
    const low = t.toLowerCase().replace(/\s+/g, ' ')
    if (out.some((ex) => ex.toLowerCase().replace(/\s+/g, ' ') === low)) continue
    if (
      out.some((ex) => {
        const el = ex.toLowerCase().replace(/\s+/g, ' ')
        if (low.length < 14 || el.length < 14) return false
        return el.includes(low) || low.includes(el)
      })
    ) {
      continue
    }
    out.push(t)
  }
  return out.join('\n\n')
}

export function assistantContentForTranscript(d: LibraryHatchWizardStepResponseWire): string {
  const chunks: string[] = []
  const am = (d.assistant_message || '').trim()
  const head = (d.headline || '').trim()
  const qu = (d.question || '').trim()
  const sub = (d.subline || '').trim()

  if (am) chunks.push(am)
  if (head) chunks.push(head)
  if (sub && !chunks.some((c) => c.toLowerCase().includes(sub.toLowerCase()) || sub.toLowerCase().includes(c.toLowerCase()))) {
    chunks.push(sub)
  }
  if (qu && qu !== head && !chunks.some((c) => c.toLowerCase() === qu.toLowerCase())) {
    chunks.push(qu)
  }
  if (d.options?.length) {
    chunks.push(`Choices: ${d.options.map((o) => o.title).join(' | ')}`)
  }
  const joined = dedupeAssistantLines(chunks)
  return joined || 'Hatch signal'
}

export function buildPendingUi(d: LibraryHatchWizardStepResponseWire): HatchPendingUi {
  let opts = (d.options ?? []).map((o) => ({
    id: String(o.id || '').trim() || `opt-${o.title}`,
    title: String(o.title || '').trim(),
    subtitle: String(o.subtitle || '').trim(),
    recommended: Boolean(o.recommended),
  }))
  let uiKind: HatchUiKindWire = d.ui_kind ?? 'free_text'
  let minSelections = Math.min(10, Math.max(0, d.min_selections ?? 1))
  let maxSelections = Math.min(10, Math.max(1, d.max_selections ?? 1))
  const blob = `${d.headline || ''} ${d.question || ''} ${d.subline || ''}`.toLowerCase()
  const moduleCountish =
    (/\bmodules?\b/.test(blob) &&
      /\b(how many|what('s| is) the (rough )?module|module count|number of modules)\b/.test(blob)) ||
    /\bmodule count\b/.test(blob) ||
    (/\bhow many\b/.test(blob) && /\bmodule/.test(blob))

  /** Star “scale” is for readiness — not for discrete module counts (those need tappable chips). */
  if (uiKind === 'scale' && moduleCountish && opts.length < 2) {
    const n = Math.min(8, Math.max(3, d.scale_max ?? 5))
    uiKind = 'single_select'
    minSelections = 1
    maxSelections = 1
    opts = Array.from({ length: n }, (_, i) => ({
      id: `mod-count-${i + 1}`,
      title: String(i + 1),
      subtitle: i === 0 ? '1 module' : `${i + 1} modules`,
      recommended: i === 2,
    }))
  }

  const numericOnlyTitles =
    opts.length >= 2 && opts.every((o) => /^\d{1,2}$/.test((o.title || '').trim()))

  /** Library coach: chip lists are clearer as “pick any that apply” (up to 5) — except pure number picks. */
  if (uiKind === 'single_select' && opts.length >= 2 && !numericOnlyTitles) {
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
  if (pending.uiKind === 'free_text') {
    if (trimmed.length < 1) return null
    if (trimmed.length >= 4) return trimmed
    if (pending.suggestedReplies.some((s) => s.trim() === trimmed)) return trimmed
    if (/^\d{1,2}\+?$/.test(trimmed)) return trimmed
    if (/^(yes|no|n\/a|na)$/i.test(trimmed.toLowerCase())) return trimmed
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
  return null
}

/** True when the composer (or chip text passed as draft) is enough to send for free_text. */
export function freeTextCoachAnswerReady(pending: HatchPendingUi, composer: string): boolean {
  return pending.uiKind === 'free_text' && buildUserTurnContent(pending, [], null, composer.trim()) != null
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
