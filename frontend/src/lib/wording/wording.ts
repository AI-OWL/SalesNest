import type { WordingAudience } from '@/lib/wording/audience';

/**
 * Role copy for KPIs, actions, and drill-downs.
 * Keyed by audience so a label change does not require editing each screen.
 */
export const wording = {
  rep: {
    tone: 'direct',
    actions: {
      startPractice: 'Prep my next call',
      assignedTraining: "What's next",
      capstone: 'Final readiness check',
      leaderboard: 'Leaderboard',
    },
    screens: {
      home: {
        resumeReady: (pct: number, moduleName: string) => `${pct}% ready for ${moduleName}`,
        score: (score: number, betterThanPct: number, scenario: string) =>
          `${score}/100 — stronger than ${betterThanPct}% of reps on ${scenario}`,
        dealValue: (prospect: string, dollars: string) =>
          `Practiced for ${prospect} — deal value ${dollars}.`,
      },
      analytics: {
        calls: 'Calls practiced',
        score: 'Call score',
        time: 'Time on calls',
        rank: 'Your rank',
        pace: 'If this pace holds',
        skills: 'Skill mix',
        weekdays: 'Which days you practiced',
        bands: 'Score bands',
      },
    },
  },
  manager: {
    tone: 'operational',
    screens: {
      analytics: {
        defaultView: 'Who needs you today',
      },
      hatch: {
        teamReadiness: 'Team readiness',
        enrolled: 'Reps enrolled',
        sessions: 'Practice sessions',
        graduated: 'Finished Hatch',
      },
    },
    actions: {
      openRep: (name: string) => `Open ${name}`,
      assignModule: 'Assign next module',
    },
  },
  owner: {
    tone: 'risk',
    screens: {
      portfolio: 'Portfolio overview',
      gathering: 'Still gathering data, not yet scored',
      flagged: 'flagged this week',
    },
  },
  company: {
    tone: 'proof',
    screens: {
      revenue: 'Revenue Impact Summary',
    },
  },
} as const;

export function wordingFor(audience: WordingAudience) {
  return wording[audience];
}
