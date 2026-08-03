/** Full onboarding: 1 entry screen + 8 setup blocks + review. */
export const ONBOARDING_FLOW_TOTAL_STEPS = 10;

/** 1-based step index of block 1 (Company setup) after entry. */
export const ONBOARDING_TEAM_ENTRY_STEP = 2;

/** Wizard questions per block (company profile, sales team, ICP, products, process, training, culture). */
export const TEAM_BLOCK_QUESTION_COUNTS = [3, 3, 4, 4, 2, 3, 3] as const;

export const ONBOARDING_TOTAL_QUESTIONS = TEAM_BLOCK_QUESTION_COUNTS.reduce((a, b) => a + b, 0);

export const ONBOARDING_SCOPE_SUMMARY = `About ${ONBOARDING_TOTAL_QUESTIONS} focused questions across 8 setup sections. Company sources and team size are collected once up front; training customization is optional and can be finished later.`;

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

/** Top bar label: `Step 2 of 10: Company setup` */
export function formatOnboardingStepLabel(flowStep: number, blockStepIndex: number): string {
  const title = TEAM_ONBOARDING_BLOCK_TITLES[blockStepIndex] ?? '';
  const base = `Step ${flowStep} of ${ONBOARDING_FLOW_TOTAL_STEPS}`;
  return title ? `${base}: ${title}` : base;
}

/** Map team flow step (0 to 8) to block title index for progress UI. */
export function teamFlowStepToBlockIndex(teamFlowStep: number): number {
  if (teamFlowStep <= 0) return 0;
  if (teamFlowStep >= 8) return 8;
  return teamFlowStep;
}
