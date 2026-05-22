import type { CompanyProfileView } from '@/types/dnaDashboard'

/** Mock payload for Server Action / design QA (15% score, single URL source). */
export const MOCK_COMPANY_PROFILE_VIEW: CompanyProfileView = {
  score: 15,
  companyName: 'Acme Labs',
  industry: 'B2B SaaS',
  profileOverview:
    'Acme Labs sells Hatch-assisted sales coaching to mid-market revenue teams. Positioning emphasizes faster ramp and measurable lift in win rates. Public materials highlight integrations with major CRMs and SOC2 readiness.',
  intelSummary:
    'Acme Labs sells Hatch-assisted sales coaching to mid-market revenue teams. Positioning emphasizes faster ramp and measurable lift in win rates. Public materials highlight integrations with major CRMs and SOC2 readiness.',
  keywords: ['Sales coaching', 'Hatch enablement', 'CRM', 'Mid-market', 'Ramp time', 'Win rate', 'SOC2'],
  primarySource: {
    label: 'Corporate website',
    url: 'https://acmelabs.example.com',
    kind: 'url',
  },
  validation: [
    { id: 'v1', label: 'Website crawl', status: 'verified', detail: 'Homepage + pricing indexed' },
    { id: 'v2', label: 'ICP & buyer notes', status: 'needs_check', detail: 'Only partial role coverage' },
    { id: 'v3', label: 'Objection library', status: 'missing', detail: 'No uploads yet' },
    { id: 'v4', label: 'Competitive intel', status: 'needs_check', detail: 'Mentions competitors without depth' },
  ],
  coachTips: ['Tie pricing language to the same story as your homepage for consistent drills.'],
  gaps: [
    {
      id: 'g1',
      title: 'Ideal customer profile',
      description: 'Add buyer roles, pains, and company size so drills sound like your real deals.',
      priority: 'high',
      resolveAction: 'icp',
    },
    {
      id: 'g2',
      title: 'Objection & talk-track coverage',
      description: 'Upload calls, objection sheets, or internal FAQs reps actually use.',
      priority: 'high',
      resolveAction: 'file',
    },
    {
      id: 'g3',
      title: 'Pricing & packaging context',
      description: 'Connect a pricing page or one-pager so negotiation practice stays accurate.',
      priority: 'medium',
      resolveAction: 'url',
    },
  ],
  healthScores: {
    overall: 15,
    product: 35,
    objections: 0,
    competitors: 10,
    icp: 12,
    pricing: 5,
  },
  lastUpdatedAt: new Date().toISOString(),
}
