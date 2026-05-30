/** Full onboarding journey (welcome → 8 team blocks → review) — used for progress UI. */
export const ONBOARDING_FLOW_TOTAL_STEPS = 10;

/** 1-based step index of the first team flow screen (after welcome / path pick). */
export const ONBOARDING_TEAM_ENTRY_STEP = 2;

/** Wizard questions per team block (company, sales team, ICP, products, process, training, culture). */
export const TEAM_BLOCK_QUESTION_COUNTS = [4, 4, 4, 4, 2, 3, 3] as const;

export const ONBOARDING_TOTAL_QUESTIONS = TEAM_BLOCK_QUESTION_COUNTS.reduce((a, b) => a + b, 0);

/** Shown once at the start of team setup so step vs question counters make sense. */
export const ONBOARDING_SCOPE_SUMMARY = `About ${ONBOARDING_TOTAL_QUESTIONS} questions across ${TEAM_BLOCK_QUESTION_COUNTS.length} setup sections (a few optional at the end of each), plus integrations and review.`;

/** Canonical team onboarding blocks (matches product spec). */
export const TEAM_ONBOARDING_BLOCK_TITLES = [
  'Company setup',
  'Sales team structure',
  'Ideal customer profile',
  'Products & services',
  'Sales process',
  'Training customization',
  'Communication standards',
  'AI training data',
  'Review & generate DNA',
] as const;

/** Top bar label: `Step 3 of 10: Products & services` */
export function formatOnboardingStepLabel(flowStep: number, blockStepIndex: number): string {
  const title = TEAM_ONBOARDING_BLOCK_TITLES[blockStepIndex] ?? '';
  const base = `Step ${flowStep} of ${ONBOARDING_FLOW_TOTAL_STEPS}`;
  return title ? `${base}: ${title}` : base;
}
