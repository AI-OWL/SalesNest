export const GOAL_OPTIONS: Record<string, string[]> = {
  'Cold Calls': [
    'Handle Objections Better',
    'Improve Discovery Calls',
    'Build Stronger Relationships',
    'Close More Deals',
  ],
  'Cold Emails': [
    'Increase Pipeline',
    'Improve Follow-Up',
    'Close More Deals',
    'Better Presentations',
  ],
  'LinkedIn Outreach': [
    'Build Stronger Relationships',
    'Increase Pipeline',
    'Improve Follow-Up',
    'Close More Deals',
  ],
  'In-Person': [
    'Better Presentations',
    'Build Stronger Relationships',
    'Handle Objections Better',
    'Close More Deals',
  ],
  'Referrals': [
    'Build Stronger Relationships',
    'Shorten Sales Cycles',
    'Close More Deals',
    'Increase Pipeline',
  ],
  'Warm Intros': [
    'Build Stronger Relationships',
    'Improve Discovery Calls',
    'Close More Deals',
    'Shorten Sales Cycles',
  ],
  'Inbound Leads': [
    'Shorten Sales Cycles',
    'Improve Discovery Calls',
    'Close More Deals',
    'Handle Objections Better',
  ],
  'Events / Trade Shows': [
    'Better Presentations',
    'Build Stronger Relationships',
    'Improve Follow-Up',
    'Increase Pipeline',
  ],
};

export const ALL_GOALS = [
  'Close More Deals',
  'Improve Discovery Calls',
  'Handle Objections Better',
  'Build Stronger Relationships',
  'Increase Pipeline',
  'Shorten Sales Cycles',
  'Improve Follow-Up',
  'Better Presentations',
];

export function getGoalsForOutreachTypes(outreachTypes: string[]): string[] {
  const goalSet = new Set<string>();
  for (const type of outreachTypes) {
    const goals = GOAL_OPTIONS[type] || ALL_GOALS;
    for (const goal of goals) {
      goalSet.add(goal);
    }
  }
  // If no types selected, show all goals
  if (goalSet.size === 0) {
    return ALL_GOALS;
  }
  return Array.from(goalSet);
}
