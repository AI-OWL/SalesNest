/**
 * Landing capabilities — condensed “how we help” chapters spoken by Alex.
 * Keep in sync with apps/api/app/features/landing/features.py ids.
 */
export type LandingCapabilityIconKey =
  | 'brain'
  | 'sparkles'
  | 'mic2'
  | 'barChart3'
  | 'link2'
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
    label: 'Company Information',
    story:
      'Your product, buyers, and objections in one source of truth. Everything Hatch builds starts here.',
    iconKey: 'brain',
  },
  {
    id: 'courses-from-dna',
    label: 'Courses from your DNA',
    story:
      'Hatch drafts courses by role, from new hire to veteran, so people practice the motion they actually run.',
    iconKey: 'sparkles',
  },
  {
    id: 'practice-and-coach',
    label: 'Practice & coaching',
    story:
      'Roleplay your buyers, get scored, retry the weak moment, then leave with notes and a coach plan.',
    iconKey: 'mic2',
  },
  {
    id: 'readiness-insights',
    label: 'Readiness insights',
    story:
      'See who is ready, which skills are leaking deals, and who is putting in real practice.',
    iconKey: 'barChart3',
  },
  {
    id: 'crm-context',
    label: 'CRM in the loop',
    story: 'HubSpot or Salesforce feeds the gym so practice matches the deals on the calendar.',
    iconKey: 'link2',
  },
  {
    id: 'see-it-live',
    label: 'See it on your motion',
    story: 'Placement, library, quizzes, certifications. Book a discovery call and we run it on your product.',
    iconKey: 'ellipsis',
  },
]
