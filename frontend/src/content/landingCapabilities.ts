/**
 * Landing page capability carousel copy — single source for SSR + client hydration.
 * Use Hatch branding in labels (not legacy "AI …" strings).
 */
export type LandingCapabilityIconKey =
  | 'users'
  | 'mic2'
  | 'barChart3'
  | 'fileText'
  | 'bot'

export type LandingCapabilityData = {
  id: string
  label: string
  eyebrow: string
  title: string
  description: string
  features: string[]
  iconKey: LandingCapabilityIconKey
  stats: { label: string; value: string }[]
  snapshot: { label: string; value: number }[]
  moduleNote: string
  accent: string
}

export const LANDING_CAPABILITIES: LandingCapabilityData[] = [
  {
    id: 'new-hire-onboarding',
    label: 'New Hire Onboarding',
    eyebrow: 'Ramp faster',
    title: 'Ramp faster with onboarding built from your real sales motion',
    description:
      'Give every hire a clear path from company context to practice. SalesNest turns your Company DNA into role-specific modules, checkpoints, and manager-ready progress.',
    features: ['Role-based paths', 'Company DNA modules', 'Ramp milestones', 'Manager checkpoints', 'Readiness proof'],
    iconKey: 'users',
    accent: '#4F8EF7',
    stats: [
      { label: 'Ramp plan', value: '14 days' },
      { label: 'Modules', value: '12' },
      { label: 'Ready', value: '82%' },
    ],
    snapshot: [
      { label: 'Product fluency', value: 86 },
      { label: 'Buyer context', value: 74 },
      { label: 'Talk-track recall', value: 68 },
    ],
    moduleNote: 'Assign a first-week path with product basics, ICP context, and objection practice.',
  },
  {
    id: 'hatch-roleplay',
    label: 'Hatch Roleplay',
    eyebrow: 'Train with clarity',
    title: 'Practice realistic buyer conversations before real pipeline is at risk',
    description:
      'Reps run discovery, objection handling, and follow-up conversations with Hatch buyers that reflect your market, product, and deal scenarios.',
    features: ['Hatch buyer personas', 'Voice practice', 'Objection drills', 'Transcript review', 'Instant scoring'],
    iconKey: 'mic2',
    accent: '#6FA3FF',
    stats: [
      { label: 'Sessions', value: '248' },
      { label: 'Avg score', value: '87' },
      { label: 'Lift', value: '+14%' },
    ],
    snapshot: [
      { label: 'Discovery quality', value: 86 },
      { label: 'Objection handling', value: 74 },
      { label: 'Confidence', value: 79 },
    ],
    moduleNote: 'Create a focused roleplay from the weak moment and let reps retry until ready.',
  },
  {
    id: 'performance-management',
    label: 'Performance Management',
    eyebrow: 'Close more',
    title: 'See who is ready, who is stuck, and what your team needs to develop',
    description:
      'Managers get a clean view of readiness, score movement, practice quality, and team risk without digging through scattered dashboards.',
    features: ['Readiness view', 'Team trends', 'Skill scorecards', 'Manager summaries', 'Follow-up priorities'],
    iconKey: 'barChart3',
    accent: '#5C9CFF',
    stats: [
      { label: 'On track', value: '74%' },
      { label: 'At risk', value: '6' },
      { label: 'Coached', value: '18' },
    ],
    snapshot: [
      { label: 'Pipeline readiness', value: 82 },
      { label: 'Practice completion', value: 76 },
      { label: 'Skill movement', value: 64 },
    ],
    moduleNote: 'Turn team signals into one coaching plan for the week.',
  },
  {
    id: 'tactical-feedback',
    label: 'Tactical Feedback',
    eyebrow: 'Train with clarity',
    title: 'Give reps feedback they can act on immediately',
    description:
      'Every practice session becomes specific coaching: what worked, what missed, why it matters, and the next move to improve.',
    features: ['Call summaries', 'Skill scoring', 'Talk-track gaps', 'Next best action', 'Manager notes'],
    iconKey: 'fileText',
    accent: '#8E8E9A',
    stats: [
      { label: 'Notes', value: 'Live' },
      { label: 'Gaps', value: '4' },
      { label: 'Next move', value: 'Set' },
    ],
    snapshot: [
      { label: 'Message clarity', value: 78 },
      { label: 'Proof used', value: 62 },
      { label: 'Buyer empathy', value: 84 },
    ],
    moduleNote: 'Convert feedback into a short drill with examples, retries, and proof points.',
  },
  {
    id: 'hatch-sales-coaching',
    label: 'Hatch Sales Coaching',
    eyebrow: 'Close more',
    title: 'Coach the exact behaviors that help reps close consistently',
    description:
      'SalesNest recommends what to coach next based on Company DNA, roleplay performance, and the gaps that show up across the team.',
    features: ['Hatch coaching plan', 'Personalized drills', 'Manager prompts', 'Skill trends', 'Rep follow-through'],
    iconKey: 'bot',
    accent: '#7AA7F8',
    stats: [
      { label: 'Focus', value: 'Pricing' },
      { label: 'Assigned', value: '9' },
      { label: 'Improved', value: '+21%' },
    ],
    snapshot: [
      { label: 'Pricing confidence', value: 71 },
      { label: 'Next-step control', value: 83 },
      { label: 'Close plan quality', value: 67 },
    ],
    moduleNote: 'Generate coaching moments from the patterns that are slowing deals down.',
  },
]
