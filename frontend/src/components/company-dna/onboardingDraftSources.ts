/**
 * Derive "what we captured during team onboarding" from `team_onboarding_draft`
 * and optionally intersect with Company DNA `source_files` from the workspace API.
 */

import { isRecord } from '@/lib/teamOnboardingPersistence'

export type OnboardingDocExcerpt = {
  filename: string
  excerpt: string
  char_count?: number
}

export function getOnboardingDraftUrls(draft: Record<string, unknown>): {
  primary: string | null
  linked: string[]
} {
  const ci = isRecord(draft.company_identity) ? draft.company_identity : null
  const primary =
    typeof ci?.company_website === 'string' ? ci.company_website.trim() || null : null
  const linked = Array.isArray(ci?.linked_urls)
    ? (ci!.linked_urls as unknown[])
        .filter((u): u is string => typeof u === 'string')
        .map((s) => s.trim())
        .filter(Boolean)
    : []
  return { primary, linked }
}

export function hostnameKey(url: string): string | null {
  try {
    const u = new URL(url.startsWith('http') ? url : `https://${url}`)
    return u.hostname.replace(/^www\./i, '').toLowerCase()
  } catch {
    return null
  }
}

export function collectOnboardingUrlHosts(draft: Record<string, unknown>): Set<string> {
  const { primary, linked } = getOnboardingDraftUrls(draft)
  const s = new Set<string>()
  if (primary) {
    const h = hostnameKey(primary)
    if (h) s.add(h)
  }
  for (const u of linked) {
    const h = hostnameKey(u)
    if (h) s.add(h)
  }
  return s
}

export function getOnboardingScrapedUrlExcerpts(draft: Record<string, unknown>): {
  url: string
  excerpt: string
  char_count?: number
  is_primary?: boolean
}[] {
  const en = isRecord(draft.enrichment) ? draft.enrichment : null
  if (!en || !Array.isArray(en.scraped_url_excerpts)) return []
  const out: { url: string; excerpt: string; char_count?: number; is_primary?: boolean }[] = []
  for (const row of en.scraped_url_excerpts) {
    if (!isRecord(row)) continue
    const url = String(row.url ?? '').trim()
    const excerpt = String(row.excerpt ?? '').trim()
    if (!url && !excerpt) continue
    out.push({
      url: url || 'Website',
      excerpt,
      char_count: typeof row.char_count === 'number' ? row.char_count : undefined,
      is_primary: row.is_primary === true,
    })
  }
  return out
}

export function getOnboardingDraftDocExcerpts(draft: Record<string, unknown>): {
  excerpts: OnboardingDocExcerpt[]
  namesOnly: string[]
} {
  const ci = isRecord(draft.company_identity) ? draft.company_identity : null
  const namesFromCi = Array.isArray(ci?.source_document_names)
    ? (ci!.source_document_names as unknown[])
        .filter((n): n is string => typeof n === 'string')
        .map((s) => s.trim())
        .filter(Boolean)
    : []
  const en = isRecord(draft.enrichment) ? draft.enrichment : null
  const rawEx = Array.isArray(en?.document_excerpts) ? en!.document_excerpts : []
  const excerpts: OnboardingDocExcerpt[] = []
  for (const row of rawEx) {
    if (!isRecord(row)) continue
    const filename = String(row.filename ?? '').trim()
    const excerpt = String(row.excerpt ?? '').trim()
    if (!filename && !excerpt) continue
    excerpts.push({
      filename: filename || 'Document',
      excerpt,
      char_count: typeof row.char_count === 'number' ? row.char_count : undefined,
    })
  }
  const excerptNames = new Set(excerpts.map((e) => e.filename))
  const namesOnly = namesFromCi.filter((n) => !excerptNames.has(n))
  return { excerpts, namesOnly }
}

export function getOnboardingAiAnalysis(draft: Record<string, unknown>): Record<string, unknown> | null {
  const en = isRecord(draft.enrichment) ? draft.enrichment : null
  if (!en || !isRecord(en.ai_analysis)) return null
  return en.ai_analysis
}

function sourceUsedMentionsCrm(sources: unknown): boolean {
  if (!Array.isArray(sources)) return false
  return sources.some((x) => {
    const s = String(x).toLowerCase()
    return s.includes('crm') || s.includes('hubspot') || s.includes('salesforce')
  })
}

/** True if first-pass analyzer likely incorporated CRM context (best-effort from persisted draft). */
export function onboardingDraftSuggestsCrmContext(draft: Record<string, unknown>): boolean {
  const ai = getOnboardingAiAnalysis(draft)
  if (!ai) return false
  return sourceUsedMentionsCrm(ai.sources_used)
}

export function filterDnaSourcesByOnboardingUrls(
  files: Record<string, unknown>[] | undefined,
  draft: Record<string, unknown>,
): Record<string, unknown>[] {
  if (!files?.length) return []
  const hosts = collectOnboardingUrlHosts(draft)
  if (hosts.size === 0) return []
  return files.filter((raw) => {
    const f = raw as { type?: string; url?: string | null; source_url?: string | null }
    const t = String(f.type ?? '').toLowerCase()
    if (t !== 'url') return false
    const u = String(f.url ?? f.source_url ?? '').trim()
    if (!u) return false
    const h = hostnameKey(u)
    return Boolean(h && hosts.has(h))
  })
}

export function filterDnaSourcesByOnboardingDocNames(
  files: Record<string, unknown>[] | undefined,
  draft: Record<string, unknown>,
): Record<string, unknown>[] {
  if (!files?.length) return []
  const { excerpts, namesOnly } = getOnboardingDraftDocExcerpts(draft)
  const names = new Set([...namesOnly, ...excerpts.map((e) => e.filename)])
  if (names.size === 0) return []
  return files.filter((raw) => {
    const f = raw as { type?: string; name?: string }
    const t = String(f.type ?? '').toLowerCase()
    if (!['pdf', 'doc', 'docx', 'text'].includes(t)) return false
    const n = String(f.name ?? '').trim()
    return names.has(n)
  })
}

export function filterDnaSourcesCrmPipeline(files: Record<string, unknown>[] | undefined): Record<
  string,
  unknown
>[] {
  if (!files?.length) return []
  return files.filter((raw) => {
    const f = raw as { source?: string; type?: string }
    const s = String(f.source ?? '').toLowerCase()
    const t = String(f.type ?? '').toLowerCase()
    return s === 'hubspot' || s === 'salesforce' || t === 'call'
  })
}

// ─────────────────────────────────────────────────────────────────────────────
// Split merged onboarding text (e.g. `, Web draft , `, `, AI (docs + web) , `) by source
// ─────────────────────────────────────────────────────────────────────────────

/** Normalized bucket for a merge marker segment */
export type MergeResourceChannel =
  | 'user_preamble'
  | 'web_site'
  | 'ai_docs_and_web'
  | 'icp_analyzer'
  | 'web_and_ai_note'
  | 'wizard_snippet'
  | 'unknown'

export interface ParsedMergeSegment {
  header: string
  body: string
  channel: MergeResourceChannel
}

function classifyMergeHeader(header: string): MergeResourceChannel {
  const h = header.toLowerCase()
  if (h.includes('web draft')) return 'web_site'
  if (h.includes('docs + web') || h.includes('ai (docs')) return 'ai_docs_and_web'
  if (h === 'icp' || h.startsWith('icp')) return 'icp_analyzer'
  if (h.includes('web / ai')) return 'web_and_ai_note'
  if (h.includes('additional')) return 'wizard_snippet'
  return 'unknown'
}

/**
 * Split field text on `\n\n, Label , \n` markers used when onboarding merges
 * website, analyzer, and wizard snippets into one string.
 */
export function parseMergedOnboardingField(text: string): {
  preamble: string
  segments: ParsedMergeSegment[]
} {
  const s = String(text ?? '').replace(/\r\n/g, '\n')
  // Markers may be em dashes (legacy) or commas (current copy).
  const re = /\n\n[\u2014,]\s*([^\u2014,\n][^\u2014,]*?)\s*[\u2014,]\s*\n/g
  const matches = [...s.matchAll(re)]
  if (matches.length === 0) return { preamble: s.trim(), segments: [] }

  const preamble = s.slice(0, matches[0].index ?? 0).trimEnd()
  const segments: ParsedMergeSegment[] = []
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i]
    const header = String(m[1]).trim()
    const start = (m.index ?? 0) + m[0].length
    const end = i + 1 < matches.length ? (matches[i + 1].index ?? s.length) : s.length
    const body = s.slice(start, end).trim()
    segments.push({ header, body, channel: classifyMergeHeader(header) })
  }
  return { preamble: preamble.trim(), segments }
}

export function extractBodiesForChannelsFromField(
  text: string,
  channels: readonly MergeResourceChannel[],
): string {
  const { segments } = parseMergedOnboardingField(text)
  const set = new Set(channels)
  return segments
    .filter((seg) => set.has(seg.channel) && seg.body.trim())
    .map((seg) => seg.body.trim())
    .join('\n\n')
    .trim()
}

export function fieldHasMergeSegmentChannel(
  text: string,
  channel: MergeResourceChannel,
): boolean {
  return parseMergedOnboardingField(text).segments.some((s) => s.channel === channel)
}

/** Short labels for merged-draft cards */
export function mergeChannelUiTitle(channel: MergeResourceChannel): string {
  switch (channel) {
    case 'user_preamble':
      return 'Your draft'
    case 'web_site':
      return 'From your website'
    case 'ai_docs_and_web':
      return 'From your files and website'
    case 'icp_analyzer':
      return 'Ideal customer (suggested)'
    case 'web_and_ai_note':
      return 'Website and Hatch notes'
    case 'wizard_snippet':
      return 'Additional context'
    default:
      return 'Other'
  }
}

/** Non-empty strings from first-pass analyzer that are primarily website-informed */
export function getWebDerivedAnalyzerSnippets(
  draft: Record<string, unknown>,
): { label: string; value: string }[] {
  const ai = getOnboardingAiAnalysis(draft)
  if (!ai || ai.website_scraped !== true) return []
  const out: { label: string; value: string }[] = []
  const add = (key: string, label: string) => {
    const v = String(ai[key] ?? '').trim()
    if (v) out.push({ label, value: v })
  }
  add('company_description', 'What the site says about the company')
  add('core_value_proposition', 'How the site describes your value')
  add('industry', 'Industry (from the site)')
  return out
}
