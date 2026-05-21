import type { CompanyDnaWire } from '@/types/companyDna'
import type { CompanyProfileView, DnaGapItem, DnaSourceSummary, DnaValidationRow } from '@/types/dnaDashboard'

const THRESH = 40

function primarySourceFromFiles(files: Record<string, unknown>[]): DnaSourceSummary {
  for (const raw of files) {
    const f = raw as { type?: string; source?: string; name?: string; url?: string; source_url?: string }
    const type = String(f.type ?? '').toLowerCase()
    const source = String(f.source ?? '').toLowerCase()
    const href = (f.url || f.source_url || '').trim() || null
    if (type === 'url' || source === 'web') {
      return { label: f.name || 'Website', url: href, kind: 'url' }
    }
  }
  for (const raw of files) {
    const f = raw as { type?: string; name?: string; source?: string }
    const type = String(f.type ?? '').toLowerCase()
    if (type === 'pdf' || type === 'doc' || type === 'docx') {
      return { label: f.name || 'Document', url: null, kind: 'document' }
    }
  }
  for (const raw of files) {
    const f = raw as { source?: string; name?: string }
    const source = String(f.source ?? '').toLowerCase()
    if (source === 'hubspot' || source === 'salesforce') {
      return { label: f.name || 'CRM', url: null, kind: 'crm' }
    }
  }
  return { label: 'No sources yet', url: null, kind: 'none' }
}

function keywordsFromDna(dna: CompanyDnaWire): string[] {
  const out: string[] = []
  const vps = dna.value_propositions?.filter(Boolean) ?? []
  for (const v of vps.slice(0, 6)) {
    const s = String(v).trim()
    if (s.length <= 40) out.push(s)
    else out.push(s.slice(0, 37) + '…')
  }
  if (dna.industry?.trim()) out.push(dna.industry.trim())
  const icp = dna.icp
  if (icp?.buyer_role?.trim()) out.push(icp.buyer_role.trim())
  for (const p of (icp?.pain_points ?? []).slice(0, 3)) {
    const s = String(p).trim()
    if (s && !out.includes(s)) out.push(s.length > 36 ? s.slice(0, 33) + '…' : s)
  }
  return [...new Set(out)].slice(0, 14)
}

function buildGaps(dna: CompanyDnaWire, hs: CompanyDnaWire['health_scores']): DnaGapItem[] {
  const gaps: DnaGapItem[] = []

  if (hs.product < THRESH) {
    gaps.push({
      id: 'gap-product',
      title: 'Offer & narrative depth',
      description: 'Add your website or a product deck so Hatch captures how you describe the solution.',
      priority: 'high',
      resolveAction: 'url',
    })
  }
  if (hs.icp < THRESH) {
    gaps.push({
      id: 'gap-icp',
      title: 'ICP & buyer clarity',
      description: 'Enrich buyer roles, pains, and goals — from notes, CRM, or call snippets.',
      priority: 'high',
      resolveAction: 'icp',
    })
  }
  if (hs.objections < THRESH) {
    gaps.push({
      id: 'gap-objections',
      title: 'Objection coverage',
      description: 'Upload objection lists or recordings so practice matches real pushback.',
      priority: 'high',
      resolveAction: 'file',
    })
  }
  if (hs.competitors < THRESH) {
    gaps.push({
      id: 'gap-competitors',
      title: 'Competitive positioning',
      description: 'Add a battlecard URL or doc naming competitors and your differentiators.',
      priority: 'medium',
      resolveAction: 'file',
    })
  }
  if (hs.pricing < THRESH) {
    gaps.push({
      id: 'gap-pricing',
      title: 'Pricing context',
      description: 'Link a public pricing page or internal talk-track for negotiation drills.',
      priority: 'medium',
      resolveAction: 'pricing',
    })
  }

  return gaps.slice(0, 8)
}

function buildValidation(dna: CompanyDnaWire, hs: CompanyDnaWire['health_scores'], src: DnaSourceSummary): DnaValidationRow[] {
  const rows: DnaValidationRow[] = []

  rows.push({
    id: 'val-web',
    label: 'Website / narrative source',
    status: src.kind === 'url' ? 'verified' : src.kind === 'document' ? 'needs_check' : 'missing',
    detail: src.kind === 'none' ? 'Add a public URL' : src.label,
  })

  rows.push({
    id: 'val-icp',
    label: 'ICP & buyers',
    status: hs.icp >= THRESH ? 'verified' : hs.icp > 15 ? 'needs_check' : 'missing',
  })

  rows.push({
    id: 'val-objections',
    label: 'Objections & talk tracks',
    status: hs.objections >= THRESH ? 'verified' : hs.objections > 0 ? 'needs_check' : 'missing',
  })

  rows.push({
    id: 'val-compete',
    label: 'Competitive intel',
    status: hs.competitors >= THRESH ? 'verified' : hs.competitors > 0 ? 'needs_check' : 'missing',
  })

  rows.push({
    id: 'val-pricing',
    label: 'Pricing context',
    status: hs.pricing >= THRESH ? 'verified' : 'missing',
  })

  return rows
}

export function buildCompanyProfileView(dna: CompanyDnaWire): CompanyProfileView {
  const files = Array.isArray(dna.source_files) ? dna.source_files : []
  const hs = dna.health_scores
  const overall = Math.min(100, Math.max(0, Math.round(Number(hs.overall) || 0)))
  const src = primarySourceFromFiles(files)
  const coachTips = (Array.isArray(dna.admin_gaps) ? dna.admin_gaps : [])
    .map((t) => String(t).trim())
    .filter(Boolean)
    .slice(0, 4)

  const overview =
    (dna.admin_tagline || '').trim() ||
    (Array.isArray(dna.admin_highlights) && dna.admin_highlights[0]
      ? String(dna.admin_highlights[0]).trim().slice(0, 280)
      : '') ||
    (dna.product_description || '').trim().slice(0, 900) ||
    'Add websites, documents, or CRM connections to build a concise profile for Hatch modules.'

  const intelSummary =
    overview.length > 160 ? `${overview.slice(0, 157).trimEnd()}…` : overview

  return {
    score: overall,
    companyName: dna.company_name || 'Your workspace',
    industry: dna.industry ?? null,
    profileOverview: overview,
    intelSummary,
    keywords: keywordsFromDna(dna),
    primarySource: src,
    validation: buildValidation(dna, hs, src),
    gaps: buildGaps(dna, hs),
    coachTips,
    healthScores: { ...hs },
    lastUpdatedAt: dna.last_updated_at,
  }
}
