import type { CompanyDnaWire } from '@/types/companyDna'
import {
  getOnboardingDraftDocExcerpts,
  getOnboardingDraftUrls,
  getOnboardingScrapedUrlExcerpts,
  hostnameKey,
} from '@/components/company-dna/onboardingDraftSources'

export type DnaInventoryItemKind = 'url' | 'document' | 'crm'

export type DnaInventoryOrigin = 'onboarding' | 'dna_library'

export interface DnaInventoryItem {
  id: string
  kind: DnaInventoryItemKind
  title: string
  url?: string | null
  excerpt?: string | null
  charCount?: number
  origin: DnaInventoryOrigin
  pipeline: string
  addedAt?: string | null
  isPrimary?: boolean
}

export interface DnaSourceInventory {
  items: DnaInventoryItem[]
  counts: { total: number; urls: number; docs: number; crm: number }
}

function urlDedupeKey(raw: string): string {
  const t = raw.trim()
  if (!t) return ''
  try {
    const u = new URL(t.startsWith('http') ? t : `https://${t}`)
    const host = u.hostname.replace(/^www\./i, '').toLowerCase()
    const path = u.pathname.replace(/\/$/, '') || '/'
    return `${host}${path}`
  } catch {
    return t.toLowerCase()
  }
}

function dnaFileToItem(raw: Record<string, unknown>, index: number): DnaInventoryItem | null {
  const f = raw as {
    id?: string
    name?: string
    type?: string
    source?: string
    url?: string | null
    source_url?: string | null
    added_at?: string | null
  }
  const type = String(f.type ?? '').toLowerCase()
  const source = String(f.source ?? '').toLowerCase()
  const name = String(f.name ?? '').trim() || 'Source'
  const href = String(f.url ?? f.source_url ?? '').trim() || null

  if (type === 'url' || source === 'web' || href) {
    return {
      id: String(f.id ?? `dna-url-${index}`),
      kind: 'url',
      title: name,
      url: href,
      origin: 'dna_library',
      pipeline: source === 'web' ? 'Web scrape' : 'Saved link',
      addedAt: f.added_at ?? null,
    }
  }

  if (type === 'pdf' || type === 'doc' || type === 'docx' || type === 'text') {
    return {
      id: String(f.id ?? `dna-doc-${index}`),
      kind: 'document',
      title: name,
      origin: 'dna_library',
      pipeline: 'Upload',
      addedAt: f.added_at ?? null,
    }
  }

  if (source === 'hubspot' || source === 'salesforce' || type === 'call') {
    return {
      id: String(f.id ?? `dna-crm-${index}`),
      kind: 'crm',
      title: name,
      origin: 'dna_library',
      pipeline: source === 'hubspot' ? 'HubSpot' : source === 'salesforce' ? 'Salesforce' : 'CRM',
      addedAt: f.added_at ?? null,
    }
  }

  return null
}

/** Merge DNA library rows with onboarding scrapes/uploads so KPI counts match what users actually provided. */
export function buildDnaSourceInventory(
  dna: CompanyDnaWire,
  draft: Record<string, unknown> | null | undefined,
): DnaSourceInventory {
  const items: DnaInventoryItem[] = []
  const seenUrls = new Set<string>()
  const seenDocs = new Set<string>()

  const files = Array.isArray(dna.source_files) ? dna.source_files : []
  for (let i = 0; i < files.length; i++) {
    const raw = files[i]
    if (!raw || typeof raw !== 'object') continue
    const item = dnaFileToItem(raw as Record<string, unknown>, i)
    if (!item) continue
    items.push(item)
    if (item.kind === 'url' && item.url) seenUrls.add(urlDedupeKey(item.url))
    if (item.kind === 'document') seenDocs.add(item.title.toLowerCase())
  }

  const d = draft ?? {}

  for (const row of getOnboardingScrapedUrlExcerpts(d)) {
    const key = urlDedupeKey(row.url)
    if (key && seenUrls.has(key)) continue
    if (key) seenUrls.add(key)
    items.push({
      id: `onb-url-${key || row.url}`,
      kind: 'url',
      title: row.is_primary ? 'Company website' : hostnameKey(row.url) ?? row.url,
      url: row.url,
      excerpt: row.excerpt || null,
      charCount: row.char_count,
      origin: 'onboarding',
      pipeline: 'Onboarding scrape',
      isPrimary: row.is_primary,
    })
  }

  const { primary, linked } = getOnboardingDraftUrls(d)
  const urlRows = [primary, ...linked].filter(Boolean) as string[]
  for (const u of urlRows) {
    const key = urlDedupeKey(u)
    if (!key || seenUrls.has(key)) continue
    seenUrls.add(key)
    items.push({
      id: `onb-url-decl-${key}`,
      kind: 'url',
      title: u === primary ? 'Company website' : hostnameKey(u) ?? u,
      url: u,
      origin: 'onboarding',
      pipeline: 'Onboarding',
      isPrimary: u === primary,
    })
  }

  const { excerpts, namesOnly } = getOnboardingDraftDocExcerpts(d)
  for (const ex of excerpts) {
    const key = ex.filename.toLowerCase()
    if (seenDocs.has(key)) continue
    seenDocs.add(key)
    items.push({
      id: `onb-doc-${key}`,
      kind: 'document',
      title: ex.filename,
      excerpt: ex.excerpt || null,
      charCount: ex.char_count,
      origin: 'onboarding',
      pipeline: 'Onboarding upload',
    })
  }
  for (const name of namesOnly) {
    const key = name.toLowerCase()
    if (seenDocs.has(key)) continue
    seenDocs.add(key)
    items.push({
      id: `onb-doc-name-${key}`,
      kind: 'document',
      title: name,
      origin: 'onboarding',
      pipeline: 'Onboarding upload',
    })
  }

  const urls = items.filter((x) => x.kind === 'url').length
  const docs = items.filter((x) => x.kind === 'document').length
  const crm = items.filter((x) => x.kind === 'crm').length

  return {
    items,
    counts: { total: items.length, urls, docs, crm },
  }
}

export function filterInventoryByKind(
  inventory: DnaSourceInventory,
  kind: DnaInventoryItemKind | 'all',
): DnaInventoryItem[] {
  if (kind === 'all') return inventory.items
  return inventory.items.filter((x) => x.kind === kind)
}
