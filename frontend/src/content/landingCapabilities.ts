/**
 * Landing capabilities — full product loop, spoken by the AE.
 */
export type LandingCapabilityIconKey =
  | 'brain'
  | 'sparkles'
  | 'userCog'
  | 'rocket'
  | 'mic2'
  | 'target'
  | 'fileText'
  | 'bot'
  | 'barChart3'
  | 'link2'
  | 'activity'
  | 'trophy'
  | 'ellipsis'

export type LandingCapabilityData = {
  id: string
  label: string
  story: string
  iconKey: LandingCapabilityIconKey
}

export const LANDING_CAPABILITIES: LandingCapabilityData[] = [
  {
    id: 'company-dna',
    label: 'Company DNA',
    story: 'Your product, buyers, and objections in one source of truth. Every module is built from it.',
    iconKey: 'brain',
  },
  {
    id: 'course-generation',
    label: 'Course generation',
    story: 'Hatch turns DNA into courses: lessons, quizzes, drills, and roleplays. Review, publish, assign.',
    iconKey: 'sparkles',
  },
  {
    id: 'role-personalization',
    label: 'Role personalization',
    story: 'Same DNA, different path by role. People skip what they know and practice what they sell.',
    iconKey: 'userCog',
  },
  {
    id: 'new-hire-onboarding',
    label: 'New hire onboarding',
    story: 'Day one to quota-ready. Practice the call, then prove it, before they touch pipeline.',
    iconKey: 'rocket',
  },
  {
    id: 'hatch-roleplay',
    label: 'Hatch roleplay',
    story: 'Live buyer conversations that sound like your deals. Stop practicing on real pipeline.',
    iconKey: 'mic2',
  },
  {
    id: 'score-and-retry',
    label: 'Score and retry',
    story: 'Every session is scored. Weak moments become a drill. Retry until it is clean.',
    iconKey: 'target',
  },
  {
    id: 'hatch-notes',
    label: 'Hatch notes',
    story: 'What worked, what missed, the next move. Coaching they use tomorrow, not a recap.',
    iconKey: 'fileText',
  },
  {
    id: 'hatch-coaching',
    label: 'Hatch coaching',
    story: 'The drill to assign and the one-on-one to have this week. Every manager coaches like your best.',
    iconKey: 'bot',
  },
  {
    id: 'readiness-dashboard',
    label: 'Readiness dashboard',
    story: 'Who is ready, who is stuck, what to coach. QBRs with receipts, not a hope.',
    iconKey: 'barChart3',
  },
  {
    id: 'crm-context',
    label: 'CRM context',
    story: 'HubSpot or Salesforce in the loop. Practice the deal you actually run.',
    iconKey: 'link2',
  },
  {
    id: 'skill-analytics',
    label: 'Skill analytics',
    story: 'Discovery, objections, closing, by person and team. Coach the skill that is losing deals.',
    iconKey: 'activity',
  },
  {
    id: 'team-leaderboard',
    label: 'Team leaderboard',
    story: 'Practice quality, streaks, progress. Managers see who is putting in the work.',
    iconKey: 'trophy',
  },
  {
    id: 'many-more',
    label: 'Many more',
    story: 'Placement, library, quizzes, certifications. Book a demo. We will run it on your motion.',
    iconKey: 'ellipsis',
  },
]
