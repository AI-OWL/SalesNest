/**
 * Plain-language strings for the manager workspace (v1).
 * Prefer these over internal analytics terms (throughput, cohort, scope, etc.).
 */

export const workspaceCopy = {
  whatToDoNext: {
    eyebrow: 'Your workspace',
    title: 'What to do next',
    sub: 'Finish your company profile, then fix what is slowing reps down.',
  },
  repProgress: {
    eyebrow: 'Your team',
    title: 'How your reps are doing',
    sub: 'Grouped by progress — new hires, experienced reps, and courses still in draft.',
    emptyTitle: 'No rep progress yet',
    emptySub: 'Invite reps and assign a course to see progress here.',
    inviteReps: 'Invite team',
    assignCourse: 'Assign a course',
  },
  modulePerformance: {
    eyebrow: 'Training',
    title: 'How each module is performing',
    sub: 'Pass rates and scores by module. Tap a row for a quick coaching snapshot.',
    emptyTitle: 'No module data yet',
    emptySub: 'Assign reps to a course and start practice sessions to see pass rates and scores here.',
    createCourse: 'Create course',
    inviteTeam: 'Invite team',
    assignCourse: 'Assign a course',
    viewLibrary: 'View modules in Library',
  },
  companyDna: {
    subtitle: 'The company knowledge your training is built from',
    readyMessage: 'Your profile is detailed enough to generate good training.',
    openProfile: 'Open company profile',
    createCourse: 'Create a course',
  },
  firstRun: {
    title: 'Create your first course',
    sub: 'Turn your Company DNA into a training course for new hires, then invite reps to practice.',
    cta: 'Create your first course',
    secondaryCta: 'Invite reps',
  },
  attentionFooter: 'Manage people on the Team page. See history under Analytics.',
  aiDisclaimer: {
    label: 'AI-generated content',
    body:
      'Training modules and materials are created with SalesNest AI and may contain errors or inaccuracies. Review and validate all content before you share it with your team. Not professional advice.',
  },
} as const
