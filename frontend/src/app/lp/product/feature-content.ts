export const productFeatures = [
  {
    slug: 'company-dna',
    navTitle: 'Company DNA',
    eyebrow: 'Company DNA',
    title: 'Turn your company knowledge into training that sounds like you.',
    description:
      'Company DNA collects your website, documents, CRM context, buyer notes, objections, proof points, and talk tracks into one training source. SalesNest uses it to generate modules, roleplays, feedback, and readiness reports that match your actual sales motion.',
    roi: [
      { value: '48h', label: 'from context to first training path' },
      { value: '1', label: 'source of truth for product, buyers, and objections' },
      { value: '3x', label: 'less manager time spent recreating training context' },
    ],
    how: [
      'Add URL, document, and CRM sources',
      'SalesNest maps products, buyers, objections, proof, and talk tracks',
      'Hatch modules and roleplays use that context automatically',
      'Managers see a readiness report card instead of raw content folders',
    ],
    outcomes: ['On-brand modules', 'Better objection drills', 'Faster new-hire ramp', 'Reusable training memory'],
    testimonial:
      'Company DNA made our onboarding specific overnight. New reps finally practiced our buyers, our proof, and our objections.',
    author: 'Revenue Enablement Lead',
  },
  {
    slug: 'ai-module-builder',
    navTitle: 'Hatch module builder',
    eyebrow: 'Hatch Modules',
    title: 'Generate role-specific training modules without starting from a blank page.',
    description:
      'SalesNest turns Company DNA into onboarding paths, quizzes, objection drills, coaching prompts, and practice assignments for each role and cohort.',
    roi: [
      { value: '60m', label: 'to create a first module set' },
      { value: '12+', label: 'module types from one source' },
      { value: '40%', label: 'less manual enablement production work' },
    ],
    how: [
      'Choose the role, skill, and outcome',
      'Generate modules from Company DNA',
      'Review and publish to the right hires',
      'Track completion and skill movement',
    ],
    outcomes: ['Faster content creation', 'Consistent training paths', 'Manager review', 'Module performance proof'],
    testimonial:
      'We stopped building one-off decks. SalesNest gives us a clean starting point and managers can adjust instead of creating.',
    author: 'Sales Training Manager',
  },
  {
    slug: 'voice-role-play',
    navTitle: 'Voice role-play',
    eyebrow: 'Voice Role-Play',
    title: 'Let reps practice high-stakes conversations before real leads.',
    description:
      'Voice roleplay gives reps realistic buyer simulations for discovery, qualification, objections, pricing, and next-step control, then scores the behaviors that matter.',
    roi: [
      { value: '248', label: 'practice sessions without using real pipeline' },
      { value: '+14%', label: 'skill lift after repeated drills' },
      { value: '0', label: 'live prospects needed for practice' },
    ],
    how: [
      'Select a buyer persona and scenario',
      'Rep practices by voice',
      'SalesNest scores clarity, confidence, and technique',
      'Rep retries the weak moment until ready',
    ],
    outcomes: ['Safer practice', 'Better objection handling', 'Confidence before calls', 'Transcript-backed coaching'],
    testimonial:
      'The first time reps hear a hard objection should not be on a real deal. Voice roleplay changed that for us.',
    author: 'VP Sales',
  },
  {
    slug: 'readiness-analytics',
    navTitle: 'Readiness analytics',
    eyebrow: 'Readiness Analytics',
    title: 'Know who is ready, who is stuck, and what to coach next.',
    description:
      'Readiness analytics turn practice activity into manager-ready signals: score movement, skill gaps, cohort progress, ramp risk, and the next coaching priority.',
    roi: [
      { value: '74%', label: 'cohort readiness visible at a glance' },
      { value: '6', label: 'at-risk reps surfaced early' },
      { value: '1', label: 'manager view for weekly coaching decisions' },
    ],
    how: [
      'Collect scores from modules and roleplays',
      'Map gaps by skill and cohort',
      'Prioritize manager follow-up',
      'Show whether coaching improved the skill',
    ],
    outcomes: ['Early ramp risk detection', 'Focused coaching', 'Cleaner manager reporting', 'Proof training worked'],
    testimonial:
      'Instead of asking who finished training, we can see who is actually ready and where managers should spend time.',
    author: 'Sales Operations Director',
  },
  {
    slug: 'crm-sync',
    navTitle: 'CRM sync',
    eyebrow: 'CRM Sync',
    title: 'Connect pipeline context so training reflects the deals reps actually face.',
    description:
      'CRM sync brings deal stages, lost reasons, buyer context, fields, and pipeline patterns into SalesNest so modules and roleplays stay tied to real revenue signals.',
    roi: [
      { value: '412', label: 'deals used as training context' },
      { value: '18', label: 'fields mapped into Company DNA' },
      { value: 'live', label: 'pipeline-informed coaching signals' },
    ],
    how: [
      'Connect HubSpot or Salesforce',
      'Map deal context and buyer fields',
      'Use pipeline patterns in modules and roleplays',
      'Coach from real lost reasons and stage risks',
    ],
    outcomes: ['Pipeline-specific practice', 'Better lost-reason training', 'CRM-backed roleplays', 'Relevant manager coaching'],
    testimonial:
      'CRM context made training feel connected to the week’s pipeline, not a separate enablement project.',
    author: 'RevOps Lead',
  },
] as const

export type ProductFeature = (typeof productFeatures)[number]

export function getProductFeature(slug: string) {
  return productFeatures.find((feature) => feature.slug === slug)
}
