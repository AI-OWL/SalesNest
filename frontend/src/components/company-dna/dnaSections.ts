import type { DnaInventoryItem } from '@/lib/profileStrength/buildDnaSourceInventory'
import type { WorkspaceConnection, WorkspaceProviderId } from '@/features/workspace/api'
import type { CRMConnection, CRMProvider } from '@/types'
import type { CompanyDnaWire, ProfileStrengthDimension } from '@/types/companyDna'
import { parseMergedOnboardingField } from './onboardingDraftSources'

// ── Tabs ────────────────────────────────────────────────────────────────────

export type DnaTab = 'knowledge' | 'sources' | 'tools'
export const DNA_TAB_PARAM = 'dna_tab'

export function resolveDnaTab(params: URLSearchParams | { get(k: string): string | null }, hash = ''): DnaTab {
  const tab = params.get(DNA_TAB_PARAM)
  if (tab === 'knowledge' || tab === 'sources' || tab === 'tools') return tab
  if (params.get('callback') || params.get('workspace_callback') || params.get('workspace_error')) return 'tools'
  if (hash === 'company-dna-sources') return 'sources'
  if (hash === 'company-dna-workspace-integrations') return 'tools'
  return 'knowledge'
}

// ── Knowledge sections ──────────────────────────────────────────────────────

export type DnaSectionId =
  | 'what_you_sell' | 'icp' | 'objections' | 'pricing'
  | 'competitors' | 'great_looks' | 'culture' | 'company_identity'

export type DnaSection = {
  id: DnaSectionId
  /** Onboarding step that stores these fields. */
  stepId: string
  title: string
  about: string
  empty: string
  /** Field keys in display order, with the short label shown on the card. */
  fields: [key: string, label: string][]
  dimension?: ProfileStrengthDimension
  list?: { noun: string; commas?: boolean }
}

export const DNA_SECTIONS: DnaSection[] = [
  {
    id: 'what_you_sell', stepId: 'what_you_sell', title: 'Products & Offerings', about: 'What you sell and why buyers choose it', dimension: 'product',
    empty: 'Describe what you sell and what sets it apart.',
    fields: [['one_line_pitch', 'Pitch'], ['core_product_service', 'Offering'], ['key_features_or_differentiators', 'Strengths']],
  },
  {
    id: 'icp', stepId: 'icp', title: 'Buyer Personas', about: 'Who buys from you and what drives them', dimension: 'icp',
    empty: 'Describe who buys from you and what they care about.',
    fields: [['primary_buyer_persona', 'Primary buyer'], ['ideal_customer_profile', 'Ideal customer'], ['secondary_personas', 'Other buyers'], ['pain_points', 'Pain points'], ['trigger_events', 'Buying triggers']],
  },
  {
    id: 'objections', stepId: 'icp', title: 'Objection Playbook', about: 'Common pushback and how to respond', dimension: 'objections',
    empty: 'Add the pushback your reps hear most often.',
    fields: [['common_objections', 'Objections']], list: { noun: 'objection' },
  },
  {
    id: 'pricing', stepId: 'what_you_sell', title: 'Pricing & Deals', about: 'How you price and how deals typically run', dimension: 'pricing',
    empty: 'Add how you price, typical deal size, and sales cycle.',
    fields: [['pricing_model', 'Pricing'], ['acv_deal_size', 'Deal size'], ['sales_cycle_length', 'Sales cycle']],
  },
  {
    id: 'competitors', stepId: 'what_you_sell', title: 'Competitors', about: 'Who you compete with and how you win', dimension: 'competitors',
    empty: 'List the competitors your buyers compare you with.',
    fields: [['top_competitors', 'Competitors']], list: { noun: 'competitor', commas: true },
  },
  {
    id: 'great_looks', stepId: 'great_looks', title: 'Winning Playbook', about: 'What your best reps do and why deals close',
    empty: 'Share what your best reps do and why deals are won or lost.',
    fields: [['top_performer_description', 'Top performers'], ['key_metrics', 'Key metrics'], ['win_story_example', 'Win story'], ['loss_story_example', 'Loss story'], ['new_hire_failure_reasons', 'Common pitfalls']],
  },
  {
    id: 'culture', stepId: 'culture', title: 'Culture & Voice', about: 'Your values and how your team sounds',
    empty: 'Add your values and how your team should sound.',
    fields: [['voice_style_ids', 'Style'], ['core_values', 'Values'], ['day_one_pride', 'Team pride'], ['off_limits', 'Avoid']],
  },
  {
    id: 'company_identity', stepId: 'company_identity', title: 'Company Profile', about: 'The basics about your business',
    empty: 'Add your company name, market, and website.',
    fields: [['organization_name', 'Company'], ['industry_subvertical', 'Industry'], ['geography_markets', 'Markets'], ['company_website', 'Website'], ['onboarding_team_size', 'Sales team'], ['headcount_total', 'Headcount'], ['company_stage', 'Stage'], ['context_notes', 'Context']],
  },
]

/** Strip merge markers, list bullets, and markdown so raw answers read cleanly on a card. */
export function cleanLines(raw: string | undefined): string[] {
  const { preamble, segments } = parseMergedOnboardingField(raw ?? '')
  return [preamble, ...segments.map((s) => s.body)]
    .join('\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => !/^— (Web|Document) snapshot \(.*\):$/.test(l) && !/^—.*[^\d\s].*—$/.test(l))
    .map((l) => l.replace(/^([-*•]|#{1,3}|\d{1,2}[.)])\s+/, '').replace(/\*\*/g, '').trim())
    .filter(Boolean)
}

const PARAGRAPH_FIELDS = new Set(['one_line_pitch', 'core_product_service', 'pricing_model', 'ideal_customer_profile', 'primary_buyer_persona', 'organization_name', 'industry_subvertical', 'company_website', 'win_story_example'])

/** Only edited fields are written back, so untouched auto-filled values keep following their source. */
export function applyEdits(stored: Record<string, string>, shown: Record<string, string>, edited: Record<string, string>) {
  const next = { ...stored }
  for (const [k, v] of Object.entries(edited)) if ((v ?? '') !== (shown[k] ?? '')) next[k] = v
  return next
}

const norm = (s: string) => s.trim().toLowerCase()

export function summarizeSection(section: DnaSection, values: Record<string, string>, dna?: CompanyDnaWire | null) {
  const rows = section.fields
    .map(([key, label]) => {
      // Paragraph fields put the user's own answer first; keep the card to that answer.
      const raw = values[key] ?? ''
      const lines = cleanLines(PARAGRAPH_FIELDS.has(key) ? raw.split('\n\n')[0] : raw)
      return { key, label, value: lines.join(' · ').replace(' avg deal size (CRM)', '').replace(/(\d+)-day sales cycle \(CRM\)/, '$1 days') }
    })
    .filter((r) => r.value)
  let items: { text: string; detail?: string }[] = []
  if (section.list) {
    const lines = cleanLines(values[section.fields[0][0]])
    const parts = section.list.commas ? lines.flatMap((l) => l.split(/[,;]/)).map((p) => p.trim()).filter(Boolean) : lines
    const details = new Map<string, string>(
      section.id === 'objections'
        ? (dna?.objections ?? []).map((o) => [norm(o.text ?? ''), o.ai_response?.trim() ?? ''])
        : (dna?.competitors ?? []).map((c) => [norm(c.name ?? ''), (c.our_differentiator || c.positioning || '').trim()]),
    )
    const seen = new Set<string>()
    items = parts.filter((p) => !seen.has(norm(p)) && seen.add(norm(p))).map((text) => ({ text, detail: details.get(norm(text)) || undefined }))
  }
  const badge = section.list
    ? items.length ? `${items.length} ${section.list.noun}${items.length === 1 ? '' : 's'}` : null
    : rows.length ? `${rows.length}/${section.fields.length} filled` : null
  return { rows, items, badge }
}

// ── Tools ───────────────────────────────────────────────────────────────────

export const DEAL_CRMS: CRMProvider[] = ['hubspot', 'salesforce']

export const TOOL_COPY: Record<string, { kind: string; usedFor: string; description: string }> = {
  hubspot: { kind: 'CRM', usedFor: 'Objections, deals & competitors', description: 'Turns recent deals into objections, deal metrics, and competitor insights.' },
  salesforce: { kind: 'CRM', usedFor: 'Objections, deals & competitors', description: 'Turns recent opportunities into objections, deal metrics, and competitor insights.' },
  followupboss: { kind: 'CRM', usedFor: 'Contacts', description: 'Links your Follow Up Boss account. Deal insights need HubSpot or Salesforce.' },
  google_drive: { kind: 'Files', usedFor: 'Coaching context', description: 'Tracks new and updated playbooks, decks, and enablement files.' },
  notion: { kind: 'Files', usedFor: 'Coaching context', description: 'Tracks wiki pages and playbooks in your workspace.' },
  google_gmail: { kind: 'Email', usedFor: 'Coaching context', description: 'Adds recent email activity to coaching context.' },
  outlook: { kind: 'Email', usedFor: 'Coaching context', description: 'Adds recent email activity to coaching context.' },
  google_calendar: { kind: 'Calendar', usedFor: 'Meeting activity', description: 'Adds meetings and calendar events to rep activity context.' },
  google_chat: { kind: 'Chat', usedFor: 'Team activity', description: 'Adds team chat activity to coaching context.' },
  slack: { kind: 'Chat', usedFor: 'Team activity', description: 'Adds channel activity to coaching context.' },
  microsoft_teams: { kind: 'Chat', usedFor: 'Team activity', description: 'Adds Teams chats and channels to coaching context.' },
}

export type DnaTool = {
  key: string
  id: string
  via: 'crm' | 'workspace'
  isCrm: boolean
  kind: string
  usedFor: string
  description: string
  connected: boolean
  /** This connection can pull data into SalesNest. */
  canSync: boolean
  canAutoSync: boolean
  autoSync: boolean
  frequency: string
  lastSyncAt: string | null
  checkedAt: string | null
  syncing: boolean
  error: string | null
  /** Why sync is unavailable, when it is. */
  note: string | null
  deals: number
}

const isLive = (status: string) => status === 'connected' || status === 'error' || status === 'syncing'

export function buildTools(
  crm: CRMConnection[],
  workspace: WorkspaceConnection[],
  workspaceCatalog: WorkspaceProviderId[],
  crmSyncing = false,
): DnaTool[] {
  const liveCrm = crm.filter((c) => isLive(c.status))
  const liveWs = workspace.filter((c) => isLive(c.status))
  // Mirrors the backend: one CRM per org feeds Company DNA, HubSpot first.
  const primary = DEAL_CRMS.find((p) => liveCrm.some((c) => c.provider === p && c.status === 'connected'))
  const base = { canSync: false, canAutoSync: false, autoSync: false, frequency: 'Every 15 minutes', lastSyncAt: null, checkedAt: null, syncing: false, error: null, note: null, deals: 0 }
  const copy = (id: string) => TOOL_COPY[id] ?? { kind: 'App', usedFor: 'Coaching context', description: 'Adds activity from this tool to coaching context.' }

  const fromWs = (id: string, isCrm: boolean): DnaTool => {
    const c = liveWs.find((w) => w.provider === id)
    const failed = c && (c.status === 'error' || c.last_sync_error || c.last_sync_status === 'failed')
    return {
      ...base, ...copy(id), key: `ws:${id}`, id, via: 'workspace', isCrm, connected: Boolean(c),
      ...(isCrm ? { usedFor: 'Coaching context', description: 'Adds pipeline activity to coaching context.' } : {}),
      canSync: Boolean(c), canAutoSync: Boolean(c) && c?.sync_mode !== 'webhook',
      autoSync: Boolean(c?.watch_enabled), lastSyncAt: c?.last_sync_at ?? null,
      syncing: ['running', 'syncing', 'in_progress'].includes((c?.last_sync_status ?? '').toLowerCase()),
      error: failed ? c.last_sync_error || 'The last sync failed.' : null,
    }
  }

  const crms = ([...DEAL_CRMS, 'followupboss'] as CRMProvider[]).map((id): DnaTool => {
    const c = liveCrm.find((x) => x.provider === id)
    if (!c && liveWs.some((w) => w.provider === id)) return fromWs(id, true)
    const isPrimary = Boolean(c) && id === primary
    const failed = c && (c.status === 'error' || c.last_sync_status === 'failed')
    let note: string | null = null
    if (c && !isPrimary) {
      note = id === 'followupboss'
        ? 'Connected. Deal insights need HubSpot or Salesforce.'
        : c.status === 'connected' ? 'Company DNA reads from HubSpot while both CRMs are connected.' : 'Reconnect this CRM to resume syncing.'
    }
    return {
      ...base, ...copy(id), key: `crm:${id}`, id, via: 'crm', isCrm: true, connected: Boolean(c),
      canSync: isPrimary, canAutoSync: isPrimary, autoSync: isPrimary && Boolean(c?.auto_sync_enabled),
      frequency: c?.sync_frequency || 'Every 1 hour', lastSyncAt: c?.last_sync_at ?? null,
      checkedAt: c?.auto_sync_checked_at ?? null, syncing: isPrimary && crmSyncing,
      error: failed ? c.last_sync_error || 'The last sync failed.' : null, note,
      deals: c?.last_sync_deals_count ?? 0,
    }
  })

  const crmIds = new Set<string>([...DEAL_CRMS, 'followupboss'])
  const appIds = [...new Set<string>([...workspaceCatalog, ...liveWs.map((c) => c.provider)])].filter((id) => !crmIds.has(id))
  return [...crms, ...appIds.map((id) => fromWs(id, false))]
}

// ── Sources ─────────────────────────────────────────────────────────────────

export type DnaSourceRow = {
  id: string
  kind: DnaInventoryItem['kind']
  title: string
  url: string | null
  type: string
  usedFor: string
  at: string | null
  fromOnboarding: boolean
  removable: boolean
  excerpt: string | null
  tool?: DnaTool
}

export const prettyUrl = (u: string) => u.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '')

function docType(title: string) {
  const ext = /\.(pdf|docx?|txt|md|csv|pptx?)$/i.exec(title)?.[1].toLowerCase()
  return !ext ? 'Document' : ext === 'pdf' ? 'PDF' : ext.startsWith('doc') ? 'Word doc' : ext.toUpperCase()
}

export function buildSourceRows(items: DnaInventoryItem[], tools: DnaTool[], toolName: (id: string) => string): DnaSourceRow[] {
  const live = tools.filter((t) => t.via === 'crm' && t.connected && t.id !== 'followupboss')
  const rows: DnaSourceRow[] = live.map((tool) => ({
    id: tool.key, kind: 'crm', title: toolName(tool.id), url: null, type: 'CRM', usedFor: tool.usedFor,
    at: tool.lastSyncAt, fromOnboarding: false, removable: false, excerpt: null, tool,
  }))
  const rest = items
    .filter((i) => !(i.kind === 'crm' && live.some((t) => i.id === `crm-${t.id}` || i.pipeline.toLowerCase() === t.id)))
    .map((i): DnaSourceRow => {
      const url = i.kind === 'url' ? i.url || (/\./.test(i.title) && !/\s/.test(i.title) ? i.title : null) : null
      const lib = i.origin === 'dna_library'
      return {
        id: i.id, kind: i.kind, url,
        title: url && prettyUrl(i.title) === prettyUrl(url) ? prettyUrl(url) : i.title,
        type: i.kind === 'url' ? 'Website' : i.kind === 'crm' ? 'CRM' : docType(i.title),
        usedFor: i.kind === 'url' ? 'Company & product info' : i.kind === 'crm' ? TOOL_COPY.hubspot.usedFor : 'Products, buyers & objections',
        // CRM rows carry a placeholder timestamp from the API.
        at: i.kind === 'crm' ? null : i.addedAt ?? null,
        fromOnboarding: !lib,
        removable: lib && i.kind !== 'crm' && !/^dna-(url|doc)-/.test(i.id),
        excerpt: i.excerpt ?? null,
      }
    })
    .sort((a, b) => (Date.parse(b.at ?? '') || 0) - (Date.parse(a.at ?? '') || 0))
  return [...rows, ...rest]
}

export function ago(iso: string | null | undefined, now = Date.now()): string | null {
  const at = iso ? Date.parse(iso) : NaN
  if (Number.isNaN(at)) return null
  const m = Math.max(0, Math.floor((now - at) / 60_000))
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  if (m < 1440) return `${Math.floor(m / 60)}h ago`
  if (m < 43200) return `${Math.floor(m / 1440)}d ago`
  return `on ${new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
}

export const every = (f: string) => f.toLowerCase().replace('every 1 hour', 'every hour')

export function latest(dates: (string | null | undefined)[]): string | null {
  return dates.reduce<string | null>((best, d) => (d && Date.parse(d) > (best ? Date.parse(best) : -Infinity) ? d : best), null)
}
