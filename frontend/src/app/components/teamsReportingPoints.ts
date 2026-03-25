import type { LucideIcon } from 'lucide-react';
import { BarChart3, ShieldCheck, Users } from 'lucide-react';

export type TeamsReportingPoint = {
  title: string;
  description: string;
  icon: LucideIcon;
};

/** Shared copy for /teams and the landing “For teams” section — single source of truth. */
export const TEAMS_REPORTING_POINTS: TeamsReportingPoint[] = [
  {
    title: 'Team readiness',
    description:
      'See which reps are practicing, streaks, and skill progression so managers can coach with data, not guesswork.',
    icon: Users,
  },
  {
    title: 'Skill & scenario analytics',
    description:
      'Break down performance by module, difficulty, and talk track — ideal for QBRs and enablement planning.',
    icon: BarChart3,
  },
  {
    title: 'Governance you can stand behind',
    description:
      'Enterprise-friendly controls and export-friendly summaries for RevOps and security reviews.',
    icon: ShieldCheck,
  },
];
