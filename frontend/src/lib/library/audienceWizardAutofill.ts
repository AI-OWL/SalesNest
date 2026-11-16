/**
 * Map audience selection → wizard defaults so later steps are pre-filled.
 * Company Information / LLM suggest still refine goal & outcomes on Details.
 */

export type AudienceAutofillSeed = {
  courseNameHint: (company?: string) => string
  difficulty: 'foundational' | 'standard' | 'advanced'
  generateFormat: 'quiz' | 'roleplay' | 'drill' | 'all'
  sellingSituations: string[]
  skillFocus: string[]
  topicSeeds: string[]
  goalSeed: string
  expectationsSeed: string
}

const NEW_HIRE: AudienceAutofillSeed = {
  courseNameHint: (c) => (c ? `${c} New Hire Onboarding` : 'New Hire Onboarding'),
  difficulty: 'foundational',
  generateFormat: 'all',
  sellingSituations: ['Discovery call', 'Company information'],
  skillFocus: ['Discovery', 'Product knowledge', 'Objection handling', 'Confidence'],
  topicSeeds: [
    'Company overview',
    'Product and offer',
    'ICP and buyers',
    'Common objections',
    'How we sell',
  ],
  goalSeed:
    'Ramp new hires on our company, offer, and buyers so they can run discovery and handle top objections on live calls.',
  expectationsSeed:
    'Explain our company and offer clearly.\nRun a basic discovery call.\nHandle the top objections without manager support.',
}

const EXPERIENCED: AudienceAutofillSeed = {
  courseNameHint: (c) => (c ? `${c} Experienced Hire Ramp` : 'Experienced Hire Ramp'),
  difficulty: 'standard',
  generateFormat: 'all',
  sellingSituations: ['Discovery call', 'Pricing objection', 'Competitor comparison'],
  skillFocus: ['Product knowledge', 'Objection handling', 'Pricing defense', 'Closing'],
  topicSeeds: [
    'What makes us different',
    'Product and pricing',
    'Objection playbook',
    'Competitive landscape',
  ],
  goalSeed:
    'Bring experienced reps up to speed on our offer, ICP, and playbook so they sell like tenured teammates.',
  expectationsSeed:
    'Position our offer against the ICP.\nDefend pricing with our playbook.\nHandle competitor comparisons on live calls.',
}

const EXISTING: AudienceAutofillSeed = {
  courseNameHint: (c) => (c ? `${c} Upskill Course` : 'Team Upskill Course'),
  difficulty: 'advanced',
  generateFormat: 'roleplay',
  sellingSituations: ['Pricing objection', 'Closing conversation', 'Follow up after demo'],
  skillFocus: ['Closing', 'Objection handling', 'Active listening'],
  topicSeeds: ['Advanced closing', 'Tough objections', 'Multi stakeholder deals'],
  goalSeed:
    'Sharpen closing and objection skills for reps who already know the company basics.',
  expectationsSeed:
    'Close multi stakeholder deals with confidence.\nHandle stacked objections without escalating.\nRun tighter follow ups after demos.',
}

const CUSTOM: AudienceAutofillSeed = {
  courseNameHint: (c) => (c ? `${c} Sales Training` : 'Sales Training Course'),
  difficulty: 'standard',
  generateFormat: 'all',
  sellingSituations: ['Discovery call'],
  skillFocus: ['Discovery', 'Objection handling'],
  topicSeeds: ['Discovery', 'Objection handling', 'Product knowledge'],
  goalSeed: 'Help this audience apply our offer and process on live customer conversations.',
  expectationsSeed:
    'Run discovery with our ICP in mind.\nHandle common objections with our playbook.',
}

export function audienceAutofillSeed(
  audienceType: string,
  audienceCustom?: string,
): AudienceAutofillSeed {
  if (audienceType === 'new_hire' && !audienceCustom?.trim()) return NEW_HIRE
  if (audienceType === 'experienced_new_hire') return EXPERIENCED
  if (audienceType === 'existing_employee') return EXISTING
  if (audienceCustom?.trim()) {
    const label = audienceCustom.trim().slice(0, 48)
    return {
      ...CUSTOM,
      courseNameHint: (c) => (c ? `${c}: ${label}` : label),
      goalSeed: `Help ${label} apply our offer and process on live calls.`,
    }
  }
  return CUSTOM
}
