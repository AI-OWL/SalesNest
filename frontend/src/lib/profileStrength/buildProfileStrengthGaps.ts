import type { CompanyDnaWire, HealthScores, ProfileStrengthDimension, ProfileStrengthGapsWire } from '@/types/companyDna'

const WEIGHTS: Record<ProfileStrengthDimension, number> = {
  product: 0.22,
  objections: 0.22,
  icp: 0.22,
  competitors: 0.18,
  pricing: 0.16,
}

const LABELS: Record<ProfileStrengthDimension, string> = {
  product: 'Offer & narrative',
  objections: 'Objections & pushback',
  icp: 'ICP & buyers',
  competitors: 'Competitive positioning',
  pricing: 'Pricing context',
}

function sourceCounts(wire: CompanyDnaWire) {
  const sf = Array.isArray(wire.source_files) ? wire.source_files : []
  let urls = 0
  let docs = 0
  let crm = 0
  for (const raw of sf) {
    const f = raw as { type?: string; source?: string }
    const type = String(f.type ?? '').toLowerCase()
    const source = String(f.source ?? '').toLowerCase()
    if (type === 'url' || source === 'web') urls++
    else if (type === 'pdf' || type === 'doc' || type === 'docx') docs++
    else if (source === 'hubspot' || source === 'salesforce') crm++
  }
  return { urls, docs, crm, total: sf.length }
}

function productHints(wire: CompanyDnaWire): string[] {
  const hints: string[] = []
  const { urls, docs, crm } = sourceCounts(wire)
  if (urls === 0) hints.push('Link your company website or a public product page')
  if (docs === 0) hints.push('Upload a product deck, one-pager, or sales PDF')
  if (crm === 0) hints.push('Connect CRM or add call notes for live deal language')
  if (!(wire.product_description || '').trim()) hints.push('Add a clear product / offer description')
  if (!(wire.company_name || '').trim()) hints.push('Confirm company name')
  if (!(wire.industry || '').trim()) hints.push('Set your industry')
  const vps = (wire.value_propositions ?? []).filter(Boolean)
  if (vps.length < 2) hints.push('Capture 2+ value propositions or proof points')
  return hints.slice(0, 6)
}

function objectionsHints(wire: CompanyDnaWire): string[] {
  const obs = wire.objections ?? []
  const hints: string[] = []
  if (obs.length === 0) hints.push('List the top objections reps hear on calls')
  else if (obs.length < 3) hints.push(`Add ${3 - obs.length} more common objections (aim for 3–5)`)
  else if (obs.length < 5) hints.push('Add 1–2 more objections for fuller drill coverage')
  const emptyRebuttals = obs.filter((o) => !(o.ai_response || '').trim()).length
  if (emptyRebuttals > 0) hints.push(`Add talk-track responses for ${emptyRebuttals} objection(s)`)
  return hints.slice(0, 5)
}

function icpHints(wire: CompanyDnaWire): string[] {
  const icp = wire.icp
  const hints: string[] = []
  if (!(icp?.description || '').trim()) hints.push('Describe your ideal customer profile')
  if (!(icp?.buyer_role || '').trim()) hints.push('Name the primary buyer role (e.g. VP Sales, HR Director)')
  const pains = (icp?.pain_points ?? []).filter(Boolean)
  if (pains.length < 2) hints.push('Add at least 2 concrete buyer pain points')
  const goals = (icp?.goals ?? []).filter(Boolean)
  if (goals.length < 1) hints.push('Add trigger events or goals that drive purchases')
  if (!(icp?.company_size || '').trim()) hints.push('Note typical company size or segment')
  return hints.slice(0, 5)
}

function competitorsHints(wire: CompanyDnaWire): string[] {
  const comps = wire.competitors ?? []
  if (comps.length === 0) return ['Name your top 2–3 competitors']
  const hints: string[] = []
  const missingDiff = comps.filter((c) => !(c.our_differentiator || '').trim())
  if (missingDiff.length > 0) {
    const names = missingDiff
      .slice(0, 3)
      .map((c) => c.name)
      .filter(Boolean)
      .join(', ')
    hints.push(
      `Add differentiators for ${missingDiff.length} competitor(s)` +
        (names ? ` (${names})` : ''),
    )
  } else if (comps.some((c) => (c.intel_score ?? 0) < 60 && (c.our_differentiator || '').trim())) {
    hints.push('Deepen competitive intel (positioning / win themes) for listed rivals')
  }
  if (comps.length < 2) hints.push('Add at least one more competitor you lose to')
  return hints.slice(0, 5)
}

function pricingHints(wire: CompanyDnaWire): string[] {
  if ((wire.pricing_context || '').trim()) return []
  const hints = ['Describe pricing model, typical ACV, and how reps talk about price']
  if (wire.deal_size_avg) hints.push('Expand deal-size context beyond the ACV number alone')
  return hints.slice(0, 3)
}

const HINT_BUILDERS: Record<ProfileStrengthDimension, (w: CompanyDnaWire) => string[]> = {
  product: productHints,
  objections: objectionsHints,
  icp: icpHints,
  competitors: competitorsHints,
  pricing: pricingHints,
}

/** Client-side mirror of backend gap analysis — instant UI without an extra round trip. */
export function buildProfileStrengthGaps(wire: CompanyDnaWire): ProfileStrengthGapsWire {
  const hs = wire.health_scores ?? ({} as HealthScores)
  const overall = Math.min(100, Math.max(0, Math.round(Number(hs.overall) || 0)))
  const gaps: ProfileStrengthGapsWire['gaps'] = []

  for (const dim of Object.keys(WEIGHTS) as ProfileStrengthDimension[]) {
    const weight = WEIGHTS[dim]
    const score = Math.min(100, Math.max(0, Math.round(Number(hs[dim]) || 0)))
    const missing = HINT_BUILDERS[dim](wire)
    if (score >= 100) continue
    if (!missing.length && score >= 85) continue
    gaps.push({
      dimension: dim,
      label: LABELS[dim],
      score,
      weight_pct: Math.round(weight * 100),
      potential_gain: Math.round(weight * (100 - score)),
      missing: missing.length ? missing : [`Strengthen ${LABELS[dim]}`],
    })
  }

  gaps.sort((a, b) => b.potential_gain - a.potential_gain || a.score - b.score)

  const coachTips = (wire.admin_gaps ?? []).map((g) => String(g).trim()).filter(Boolean).slice(0, 4)

  return {
    overall,
    remaining: Math.max(0, 100 - overall),
    health_scores: { ...hs },
    gaps,
    coach_tips: coachTips,
  }
}

export function profileStrengthDimensionLabel(dim: ProfileStrengthDimension): string {
  return LABELS[dim] ?? dim
}
