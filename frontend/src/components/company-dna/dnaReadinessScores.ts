import type { CompanyDnaInput, HatchConfigInput } from '@/features/hatch-admin/api'
import { DNA_BUILDING_OVERALL_PCT, DNA_READY_OVERALL_PCT } from '@/lib/companyDna/dnaGuidance'

function pct(n: number, d: number): number {
  if (d <= 0) return 0
  return Math.min(100, Math.round((n / d) * 100))
}

function nonempty(s: string | null | undefined): boolean {
  return Boolean((s ?? '').trim().length > 0)
}

function nonemptyList(a: string[] | null | undefined): boolean {
  return Array.isArray(a) && a.some((x) => (x ?? '').trim().length > 0)
}

export type SectionScoreRow = {
  key: string
  label: string
  score: number
}

/**
 * Heuristic completeness 0 to 100 per DNA card step and overall average.
 */
export function computeCompanyDnaSectionScores(
  form: CompanyDnaInput,
  hatch: Pick<HatchConfigInput, 'product_description' | 'core_value_proposition' | 'common_objections' | 'common_buying_scenarios'>,
  methodologyNotes: string,
): SectionScoreRow[] {
  const snapFields = [
    nonempty(form.company_name),
    nonempty(form.industry),
    nonempty(form.company_size),
    nonempty(form.company_website),
    nonempty(form.company_description),
  ]
  const snap = pct(snapFields.filter(Boolean).length, snapFields.length)

  const prodFields = [nonempty(hatch.product_description), nonempty(hatch.core_value_proposition), nonempty(form.company_one_pager)]
  const product = pct(prodFields.filter(Boolean).length, prodFields.length)

  const icpFields = [nonemptyList(form.prospect_roles), nonempty(form.icp_description), nonempty(form.prospect_company_size_range)]
  const icp = pct(icpFields.filter(Boolean).length, icpFields.length)

  const methodFields = [
    nonempty(form.sales_methodology) || nonempty(methodologyNotes),
    nonemptyList(hatch.common_buying_scenarios),
  ]
  const method = pct(methodFields.filter(Boolean).length, methodFields.length)

  const objFields = [nonemptyList(hatch.common_objections)]
  const objections = pct(objFields.filter(Boolean).length, objFields.length)

  return [
    { key: 'snap', label: 'Snapshot', score: snap },
    { key: 'product', label: 'Product', score: product },
    { key: 'icp', label: 'ICP', score: icp },
    { key: 'method', label: 'Motion', score: method },
    { key: 'objections', label: 'Objections', score: objections },
  ]
}

export function overallReadiness(rows: SectionScoreRow[]): number {
  if (!rows.length) return 0
  const sum = rows.reduce((a, r) => a + r.score, 0)
  return Math.round(sum / rows.length)
}

export type StrengthLabel = 'strong' | 'building' | 'missing'

/** Aligns section tiles with workspace DNA thresholds ({@link DNA_READY_OVERALL_PCT}). */
export function scoreToStrength(score: number): StrengthLabel {
  if (score >= DNA_READY_OVERALL_PCT) return 'strong'
  if (score >= DNA_BUILDING_OVERALL_PCT) return 'building'
  return 'missing'
}
