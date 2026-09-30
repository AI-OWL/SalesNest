import type { CompanyDnaWire } from '@/types/companyDna'

export type StepStatus = 'complete' | 'partial' | 'empty'

type AppendMode = 'lines' | 'comma' | 'paragraph'

function normalizeKey(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ')
}

function splitLinesOrBullets(text: string): string[] {
  return text
    .split(/\n+|(?:^|\n)\s*[-•*]\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function splitCommaList(text: string): string[] {
  return text
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function mergeUniqueOrdered(
  manualItems: string[],
  incomingItems: string[],
): { merged: string[]; added: number } {
  const seen = new Set<string>()
  const merged: string[] = []
  for (const item of manualItems) {
    const k = normalizeKey(item)
    if (!k || seen.has(k)) continue
    seen.add(k)
    merged.push(item)
  }
  let added = 0
  for (const item of incomingItems) {
    const k = normalizeKey(item)
    if (!k || seen.has(k)) continue
    seen.add(k)
    merged.push(item)
    added++
  }
  return { merged, added }
}

/** Manual first, then enrichment appended (deduped). */
function appendManualAndEnrichment(
  manual: string,
  enrichment: string,
  mode: AppendMode,
): { value: string; contributed: boolean } {
  const m = manual.trim()
  const c = enrichment.trim()
  if (!c) return { value: manual, contributed: false }
  if (!m) return { value: enrichment, contributed: true }

  if (mode === 'paragraph') {
    if (normalizeKey(m) === normalizeKey(c) || m.includes(c)) {
      return { value: manual, contributed: false }
    }
    return { value: `${m}\n\n${c}`, contributed: true }
  }

  const splitFn = mode === 'comma' ? splitCommaList : splitLinesOrBullets
  const { merged, added } = mergeUniqueOrdered(splitFn(m), splitFn(c))
  const separator = mode === 'comma' ? ', ' : '\n'
  return {
    value: merged.join(separator),
    contributed: added > 0,
  }
}

function formatDealSize(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n) || n <= 0) return ''
  return `$${Math.round(n).toLocaleString('en-US')} avg deal size (CRM)`
}

function formatSalesCycle(days: number | null | undefined): string {
  if (days == null || days <= 0) return ''
  return `${days}-day sales cycle (CRM)`
}

function objectionsFromDna(dna: CompanyDnaWire): string {
  return (dna.objections ?? [])
    .map((o) => o.text?.trim())
    .filter(Boolean)
    .join('\n')
}

function competitorsFromDna(dna: CompanyDnaWire): string {
  return (dna.competitors ?? [])
    .map((c) => c.name?.trim())
    .filter(Boolean)
    .join(', ')
}

function valuePropsFromDna(dna: CompanyDnaWire): string {
  return (dna.value_propositions ?? [])
    .map((v) => String(v).trim())
    .filter(Boolean)
    .join('\n')
}

function productExcerptForCard(dna: CompanyDnaWire, max = 1200): string {
  const raw = (dna.product_description || '').trim()
  if (!raw) return ''
  // Prefer the newest document/web snapshot chunk when present.
  const snapIdx = Math.max(
    raw.lastIndexOf('— Document snapshot ('),
    raw.lastIndexOf('— Web snapshot ('),
  )
  const chunk = snapIdx >= 0 ? raw.slice(snapIdx) : raw
  if (chunk.length <= max) return chunk
  return `${chunk.slice(0, max).trimEnd()}…`
}

function oneLinePitchFromDna(dna: CompanyDnaWire): string {
  const raw = (dna.product_description || '').trim()
  if (!raw) return ''
  const first = raw.split(/\n+/).map((l) => l.trim()).find(Boolean) || ''
  if (!first) return ''
  return first.length > 220 ? `${first.slice(0, 217).trimEnd()}…` : first
}

function primaryWebsiteFromDna(dna: CompanyDnaWire): string {
  const files = dna.source_files ?? []
  for (const raw of files) {
    if (!raw || typeof raw !== 'object') continue
    const f = raw as { type?: string; source?: string; url?: string; source_url?: string; name?: string }
    const type = String(f.type ?? '').toLowerCase()
    const source = String(f.source ?? '').toLowerCase()
    const href = String(f.url ?? f.source_url ?? '').trim()
    if (type === 'url' || source === 'web' || href) {
      return href || String(f.name ?? '').trim()
    }
  }
  return ''
}

function winningPatternsForGreatLooks(dna: CompanyDnaWire): string {
  const wp = (dna.winning_patterns ?? '').trim()
  if (!wp) return ''
  // Prefer non-CRM metric lines for the "great looks" card.
  const lines = wp
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .filter((l) => !/^buyer language from crm/i.test(l))
    .filter((l) => !/^stages where deals are often lost/i.test(l))
    .filter((l) => !/^crm win rate/i.test(l))
  if (lines.length) return lines.join('\n')
  return wp
}

function parseWinningPatternLines(dna: CompanyDnaWire): {
  buyerLanguage: string[]
  lostStages: string[]
  winRate: string | null
} {
  const buyerLanguage: string[] = []
  const lostStages: string[] = []
  let winRate: string | null = null
  const wp = (dna.winning_patterns ?? '').trim()
  if (!wp) return { buyerLanguage, lostStages, winRate }

  for (const line of wp.split('\n')) {
    const t = line.trim()
    if (!t) continue
    const lower = t.toLowerCase()
    if (lower.startsWith('buyer language from crm')) {
      const bit = t.replace(/^buyer language from crm deals:\s*/i, '').trim()
      if (bit) buyerLanguage.push(...splitCommaList(bit))
    } else if (lower.startsWith('stages where deals are often lost')) {
      const bit = t.replace(/^stages where deals are often lost:\s*/i, '').trim()
      if (bit) lostStages.push(...splitCommaList(bit))
    } else if (lower.startsWith('crm win rate')) {
      winRate = t.replace(/^crm win rate \(recent window\):\s*/i, '').trim() || t
    }
  }
  return { buyerLanguage, lostStages, winRate }
}

export function hasCrmEnrichmentOnDna(dna: CompanyDnaWire | null | undefined): boolean {
  if (!dna) return false
  // Only treat CRM-originated signals as CRM enrichment — not generic DNA objections/competitors
  // from website or document uploads (those were incorrectly tagging every step as CRM).
  if (dna.deal_size_avg != null && dna.deal_size_avg > 0) return true
  if (dna.sales_cycle_days != null && dna.sales_cycle_days > 0) return true
  const wp = (dna.winning_patterns ?? '').toLowerCase()
  if (wp.includes('crm')) return true
  const files = dna.source_files ?? []
  return files.some((raw) => {
    if (!raw || typeof raw !== 'object') return false
    const src = String((raw as { source?: string }).source ?? '').toLowerCase()
    return src === 'hubspot' || src === 'salesforce'
  })
}

export type DnaFieldOrigin = 'crm' | 'dna'

/**
 * Unify onboarding draft fields with Company Information wire for card display + EditDrawer.
 * Draft text wins when present; DNA fills blanks (and appends unique list items).
 */
export function mergeStepValuesForDisplay(
  stepId: string,
  draftValues: Record<string, string>,
  dna: CompanyDnaWire | null | undefined,
): {
  values: Record<string, string>
  crmFieldKeys: Set<string>
  dnaFieldKeys: Set<string>
} {
  const crmFieldKeys = new Set<string>()
  const dnaFieldKeys = new Set<string>()
  const values = { ...draftValues }

  if (!dna) {
    return { values, crmFieldKeys, dnaFieldKeys }
  }

  const apply = (key: string, enrichment: string, mode: AppendMode, origin: DnaFieldOrigin) => {
    const { value, contributed } = appendManualAndEnrichment(values[key] ?? '', enrichment, mode)
    values[key] = value
    if (!contributed) return
    if (origin === 'crm') crmFieldKeys.add(key)
    else dnaFieldKeys.add(key)
  }

  const hasCrm = hasCrmEnrichmentOnDna(dna)

  if (stepId === 'company_identity') {
    if (dna.company_name?.trim()) apply('organization_name', dna.company_name.trim(), 'paragraph', 'dna')
    if (dna.industry?.trim()) apply('industry_subvertical', dna.industry.trim(), 'paragraph', 'dna')
    const site = primaryWebsiteFromDna(dna)
    if (site) apply('company_website', site, 'paragraph', 'dna')
  }

  if (stepId === 'what_you_sell') {
    const pitch = oneLinePitchFromDna(dna)
    if (pitch) apply('one_line_pitch', pitch, 'paragraph', 'dna')
    const product = productExcerptForCard(dna)
    if (product) apply('core_product_service', product, 'paragraph', 'dna')
    const vps = valuePropsFromDna(dna)
    if (vps) apply('key_features_or_differentiators', vps, 'lines', 'dna')
    if ((dna.pricing_context || '').trim()) {
      apply('pricing_model', dna.pricing_context!.trim(), 'paragraph', 'dna')
    }
    apply('top_competitors', competitorsFromDna(dna), 'comma', hasCrm ? 'crm' : 'dna')
    if (hasCrm) {
      apply('acv_deal_size', formatDealSize(dna.deal_size_avg), 'lines', 'crm')
      apply('sales_cycle_length', formatSalesCycle(dna.sales_cycle_days), 'lines', 'crm')
    }
  }

  if (stepId === 'icp') {
    if (dna.icp?.description?.trim()) {
      apply('ideal_customer_profile', dna.icp.description.trim(), 'paragraph', 'dna')
    }
    if (dna.icp?.buyer_role?.trim()) {
      apply('primary_buyer_persona', dna.icp.buyer_role.trim(), 'paragraph', 'dna')
    }
    const pains = (dna.icp?.pain_points ?? []).map((p) => String(p).trim()).filter(Boolean)
    if (pains.length) apply('pain_points', pains.join('\n'), 'lines', 'dna')
    const goals = (dna.icp?.goals ?? []).map((g) => String(g).trim()).filter(Boolean)
    if (goals.length) apply('trigger_events', goals.join('\n'), 'lines', 'dna')
    apply('common_objections', objectionsFromDna(dna), 'lines', hasCrm ? 'crm' : 'dna')
  }

  if (stepId === 'great_looks') {
    const wp = winningPatternsForGreatLooks(dna)
    if (wp) apply('win_story_example', wp, 'paragraph', 'dna')
  }

  // culture stays draft-only (no DNA equivalent)

  return { values, crmFieldKeys, dnaFieldKeys }
}

export function countFilledValues(values: Record<string, string>): number {
  return Object.values(values).filter((v) => String(v ?? '').trim()).length
}

export function getEffectiveStepStatus(
  stepId: string,
  draft: Record<string, unknown>,
  dna: CompanyDnaWire | null | undefined,
  opts: {
    blockKey: string | null
    fieldCount: number
    getValues: (draft: Record<string, unknown>) => Record<string, string>
    getSummary: (draft: Record<string, unknown>) => string
  },
): StepStatus {
  if (opts.blockKey === null) {
    const summary = opts.getSummary(draft)
    if (summary.trim()) return 'complete'
    if (stepId === 'company_identity' && dna?.company_name?.trim()) return 'partial'
    return 'empty'
  }

  const draftValues = opts.getValues(draft)
  const { values } = mergeStepValuesForDisplay(stepId, draftValues, dna)
  const filled = countFilledValues(values)
  if (filled === 0) return 'empty'
  return filled >= opts.fieldCount * 0.6 ? 'complete' : 'partial'
}

export function effectiveStats(
  stepId: string,
  draft: Record<string, unknown>,
  draftStats: string[],
  getValues: (draft: Record<string, unknown>) => Record<string, string>,
  dna: CompanyDnaWire | null | undefined,
): string[] {
  const { values, crmFieldKeys, dnaFieldKeys } = mergeStepValuesForDisplay(
    stepId,
    getValues(draft),
    dna,
  )

  if (stepId === 'what_you_sell') {
    const stats: string[] = []
    if (values.pricing_model?.trim()) {
      stats.push(
        dnaFieldKeys.has('pricing_model') || crmFieldKeys.has('pricing_model')
          ? 'Pricing from DNA'
          : `Pricing: ${values.pricing_model}`,
      )
    }
    if (values.acv_deal_size?.trim()) {
      stats.push(
        crmFieldKeys.has('acv_deal_size') ? 'Deal size includes CRM' : `ACV: ${values.acv_deal_size}`,
      )
    }
    if (values.sales_cycle_length?.trim()) {
      stats.push(
        crmFieldKeys.has('sales_cycle_length') ? 'Cycle includes CRM' : `Cycle: ${values.sales_cycle_length}`,
      )
    }
    if (values.core_product_service?.trim() && dnaFieldKeys.has('core_product_service')) {
      stats.push('Product narrative from sources')
    }
    if (values.top_competitors?.trim()) {
      stats.push(
        crmFieldKeys.has('top_competitors') ? 'Competitors include CRM' : 'Competitors mapped',
      )
    }
    if (stats.length) return stats
  }

  if (stepId === 'icp') {
    const stats: string[] = []
    if (values.primary_buyer_persona?.trim()) {
      stats.push(`Buyer: ${values.primary_buyer_persona.split('\n')[0]}`)
    }
    if (values.pain_points?.trim()) {
      stats.push(dnaFieldKeys.has('pain_points') ? 'Pain points from DNA' : 'Pain points captured')
    }
    if (values.common_objections?.trim()) {
      const n = values.common_objections.split('\n').filter((l) => l.trim()).length
      stats.push(
        crmFieldKeys.has('common_objections')
          ? `${n} objections (manual + CRM)`
          : dnaFieldKeys.has('common_objections')
            ? `${n} objections from DNA`
            : 'Objections mapped',
      )
    }
    if (stats.length) return stats
  }

  if (stepId === 'company_identity') {
    const stats: string[] = []
    if (values.organization_name?.trim() && dnaFieldKeys.has('organization_name')) {
      stats.push(`Name from DNA: ${values.organization_name}`)
    }
    if (values.company_website?.trim()) stats.push(values.company_website.replace(/^https?:\/\//, ''))
    if (stats.length) return stats
  }

  if (stepId === 'great_looks') {
    if (values.win_story_example?.trim() && dnaFieldKeys.has('win_story_example')) {
      return ['Win patterns from DNA']
    }
  }

  return draftStats
}

export function effectiveBadges(
  stepId: string,
  draft: Record<string, unknown>,
  draftBadges: string[],
  getValues: (draft: Record<string, unknown>) => Record<string, string>,
  dna: CompanyDnaWire | null | undefined,
): string[] {
  const { crmFieldKeys, dnaFieldKeys } = mergeStepValuesForDisplay(stepId, getValues(draft), dna)
  const badges = [...draftBadges]

  if (crmFieldKeys.has('top_competitors') && !badges.some((b) => /competitor/i.test(b))) {
    badges.push('CRM competitors')
  } else if (dnaFieldKeys.has('top_competitors') && !badges.some((b) => /competitor/i.test(b))) {
    badges.push('DNA competitors')
  }
  if (crmFieldKeys.has('common_objections') && !badges.some((b) => /objection/i.test(b))) {
    badges.push('+ CRM objections')
  } else if (dnaFieldKeys.has('common_objections') && !badges.some((b) => /objection/i.test(b))) {
    badges.push('+ DNA objections')
  }
  if (crmFieldKeys.has('acv_deal_size') && !badges.some((b) => /deal|acv/i.test(b))) {
    badges.push('+ CRM deal data')
  }
  if (
    (dnaFieldKeys.has('core_product_service') || dnaFieldKeys.has('one_line_pitch')) &&
    !badges.some((b) => /source|dna|product/i.test(b))
  ) {
    badges.push('From sources')
  }

  return badges.slice(0, 4)
}

/** Pipeline-only payload for the CRM tab (no onboarding draft). */
export function crmPipelineHighlights(
  dna: CompanyDnaWire | null | undefined,
  stepId?: string,
): {
  objections: string[]
  competitors: string[]
  dealSizeLabel: string | null
  salesCycleLabel: string | null
  buyerLanguage: string[]
  lostStages: string[]
  winRate: string | null
} {
  if (!dna || !hasCrmEnrichmentOnDna(dna)) {
    return {
      objections: [],
      competitors: [],
      dealSizeLabel: null,
      salesCycleLabel: null,
      buyerLanguage: [],
      lostStages: [],
      winRate: null,
    }
  }

  const wp = parseWinningPatternLines(dna)
  const showDeals = !stepId || stepId === 'what_you_sell'
  const showIcp = !stepId || stepId === 'icp'
  // Company identity / culture / great_looks: only shared CRM summary metrics, not objections.
  const showSharedMetrics =
    !stepId || stepId === 'company_identity' || stepId === 'great_looks' || stepId === 'culture'

  return {
    objections: showIcp
      ? ((dna.objections ?? []).map((o) => o.text?.trim()).filter(Boolean) as string[])
      : [],
    competitors: showDeals
      ? ((dna.competitors ?? []).map((c) => c.name?.trim()).filter(Boolean) as string[])
      : [],
    dealSizeLabel:
      showDeals || showSharedMetrics
        ? formatDealSize(dna.deal_size_avg)?.replace(' (CRM)', '') || null
        : null,
    salesCycleLabel:
      showDeals || showSharedMetrics
        ? formatSalesCycle(dna.sales_cycle_days)?.replace(' (CRM)', '') || null
        : null,
    buyerLanguage: showIcp ? wp.buyerLanguage : [],
    lostStages: showDeals ? wp.lostStages : [],
    winRate: showDeals || showSharedMetrics ? wp.winRate : null,
  }
}

export function crmPipelineHasContent(
  pipeline: ReturnType<typeof crmPipelineHighlights>,
): boolean {
  return (
    pipeline.objections.length > 0 ||
    pipeline.competitors.length > 0 ||
    Boolean(pipeline.dealSizeLabel) ||
    Boolean(pipeline.salesCycleLabel) ||
    pipeline.buyerLanguage.length > 0 ||
    pipeline.lostStages.length > 0 ||
    Boolean(pipeline.winRate)
  )
}
