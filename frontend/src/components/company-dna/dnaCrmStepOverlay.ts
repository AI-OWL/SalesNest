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
  crmItems: string[],
): { merged: string[]; addedFromCrm: number } {
  const seen = new Set<string>()
  const merged: string[] = []
  for (const item of manualItems) {
    const k = normalizeKey(item)
    if (!k || seen.has(k)) continue
    seen.add(k)
    merged.push(item)
  }
  let added = 0
  for (const item of crmItems) {
    const k = normalizeKey(item)
    if (!k || seen.has(k)) continue
    seen.add(k)
    merged.push(item)
    added++
  }
  return { merged, addedFromCrm: added }
}

/** Manual first, then CRM items appended (deduped). */
function appendManualAndCrm(
  manual: string,
  crm: string,
  mode: AppendMode,
): { value: string; crmContributed: boolean } {
  const m = manual.trim()
  const c = crm.trim()
  if (!c) return { value: manual, crmContributed: false }
  if (!m) return { value: crm, crmContributed: true }

  if (mode === 'paragraph') {
    if (normalizeKey(m) === normalizeKey(c) || m.includes(c)) {
      return { value: manual, crmContributed: false }
    }
    return { value: `${m}\n\n${c}`, crmContributed: true }
  }

  const splitFn = mode === 'comma' ? splitCommaList : splitLinesOrBullets
  const { merged, addedFromCrm } = mergeUniqueOrdered(splitFn(m), splitFn(c))
  const separator = mode === 'comma' ? ', ' : '\n'
  return {
    value: merged.join(separator),
    crmContributed: addedFromCrm > 0,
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
  if ((dna.objections?.length ?? 0) > 0) return true
  if ((dna.competitors?.length ?? 0) > 0) return true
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

export function mergeStepValuesForDisplay(
  stepId: string,
  draftValues: Record<string, string>,
  dna: CompanyDnaWire | null | undefined,
): { values: Record<string, string>; crmFieldKeys: Set<string> } {
  const crmFieldKeys = new Set<string>()
  const values = { ...draftValues }

  if (!dna || !hasCrmEnrichmentOnDna(dna)) {
    return { values, crmFieldKeys }
  }

  const apply = (key: string, crmVal: string, mode: AppendMode) => {
    const { value, crmContributed } = appendManualAndCrm(values[key] ?? '', crmVal, mode)
    values[key] = value
    if (crmContributed) crmFieldKeys.add(key)
  }

  if (stepId === 'what_you_sell') {
    apply('acv_deal_size', formatDealSize(dna.deal_size_avg), 'lines')
    apply('sales_cycle_length', formatSalesCycle(dna.sales_cycle_days), 'lines')
    apply('top_competitors', competitorsFromDna(dna), 'comma')
  }

  if (stepId === 'icp') {
    apply('common_objections', objectionsFromDna(dna), 'lines')
    const pains = (dna.icp?.pain_points ?? []).map((p) => String(p).trim()).filter(Boolean)
    if (pains.length) apply('pain_points', pains.join('\n'), 'lines')
    if (dna.icp?.description?.trim()) {
      apply('ideal_customer_profile', dna.icp.description.trim(), 'paragraph')
    }
    if (dna.icp?.buyer_role?.trim()) {
      apply('primary_buyer_persona', dna.icp.buyer_role.trim(), 'paragraph')
    }
  }

  if (stepId === 'company_identity') {
    if (dna.company_name?.trim()) apply('organization_name', dna.company_name.trim(), 'paragraph')
    if (dna.industry?.trim()) apply('industry_subvertical', dna.industry.trim(), 'paragraph')
  }

  return { values, crmFieldKeys }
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
  const { values, crmFieldKeys } = mergeStepValuesForDisplay(stepId, getValues(draft), dna)

  if (stepId === 'what_you_sell') {
    const stats: string[] = []
    if (values.pricing_model?.trim()) stats.push(`Pricing: ${values.pricing_model}`)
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
    if (stats.length) return stats
  }

  if (stepId === 'icp') {
    const stats: string[] = []
    if (values.primary_buyer_persona?.trim()) {
      stats.push(`Buyer: ${values.primary_buyer_persona.split('\n')[0]}`)
    }
    if (values.pain_points?.trim()) {
      stats.push(crmFieldKeys.has('pain_points') ? 'Pain points include CRM' : 'Pain points captured')
    }
    if (values.common_objections?.trim()) {
      const n = values.common_objections.split('\n').filter((l) => l.trim()).length
      stats.push(
        crmFieldKeys.has('common_objections')
          ? `${n} objections (manual + CRM)`
          : 'Objections mapped',
      )
    }
    if (stats.length) return stats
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
  const { crmFieldKeys } = mergeStepValuesForDisplay(stepId, getValues(draft), dna)
  const badges = [...draftBadges]

  if (crmFieldKeys.has('top_competitors') && !badges.some((b) => /competitor/i.test(b))) {
    badges.push('CRM competitors')
  }
  if (crmFieldKeys.has('common_objections') && !badges.some((b) => /objection/i.test(b))) {
    badges.push('+ CRM objections')
  }
  if (crmFieldKeys.has('acv_deal_size') && !badges.some((b) => /deal|acv/i.test(b))) {
    badges.push('+ CRM deal data')
  }

  return badges.slice(0, 4)
}

/** Pipeline-only payload for the CRM tab (no onboarding draft). */
export function crmPipelineHighlights(dna: CompanyDnaWire | null | undefined): {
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

  return {
    objections: (dna.objections ?? []).map((o) => o.text?.trim()).filter(Boolean) as string[],
    competitors: (dna.competitors ?? []).map((c) => c.name?.trim()).filter(Boolean) as string[],
    dealSizeLabel: formatDealSize(dna.deal_size_avg)?.replace(' (CRM)', '') || null,
    salesCycleLabel: formatSalesCycle(dna.sales_cycle_days)?.replace(' (CRM)', '') || null,
    buyerLanguage: wp.buyerLanguage,
    lostStages: wp.lostStages,
    winRate: wp.winRate,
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
