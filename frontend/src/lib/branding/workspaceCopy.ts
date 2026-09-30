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
    title: 'Team training progress',
    sub: "See who's getting started, actively practicing, and ready for certification.",
    emptyTitle: 'No rep progress yet',
    emptySub: 'Invite reps and assign training to see progress here.',
    inviteReps: 'Invite reps',
    assignCourse: 'Assign training',
  },
  modulePerformance: {
    eyebrow: 'Training',
    title: 'Module performance',
    sub: 'Compare participation, pass rates, and scores to identify coaching opportunities.',
    hint: 'Select a module to view rep performance and coaching insights.',
    emptyTitle: 'No module data yet',
    emptySub: 'Assign reps to a lesson and start practice to see pass rates and scores here.',
    createCourse: 'Create training',
    inviteTeam: 'Invite reps',
    assignCourse: 'Assign training',
    viewLibrary: 'View modules in Library',
  },
  companyDna: {
    subtitle: 'The company knowledge your training is built from',
    readyMessage: 'Your profile is detailed enough to generate good training.',
    openProfile: 'Open company profile',
    createCourse: 'Create training',
  },
  firstRun: {
    title: 'Create your first training',
    sub: 'Turn your company knowledge into training for new reps, then invite reps to practice.',
    cta: 'Create training',
    secondaryCta: 'Invite reps',
  },
  attentionFooter: 'Manage people on the Team page. See history under Analytics.',
  aiDisclaimer: {
    body:
      'SalesNest prepares training with AI from your company knowledge. Review each module before you assign it, so your team learns the version you approve.',
    copyright: '© 2026 SalesNest. All rights reserved.',
  },
} as const
