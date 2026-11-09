import { create } from 'zustand';
import type { AnalyticsCompareMode } from '@/lib/analytics/analyticsDateRange';

export type AdminAnalyticsSection =
  | 'team'
  | 'courses'
  | 'voice'
  | 'crm'
  | 'onboarding';

export const ADMIN_ANALYTICS_SECTIONS: { id: AdminAnalyticsSection; label: string; blurb: string }[] = [
  { id: 'team', label: 'Team', blurb: 'Who is ramping, who needs a 1:1, and where the team is weak.' },
  {
    id: 'courses',
    label: 'Courses',
    blurb: 'Whole-team Hatch course progress: enrollment, lesson pass rates, stuck reps, and certification.',
  },
  {
    id: 'voice',
    label: 'Voice practice',
    blurb: 'Whole-team Training Hub practice: session volume, scores, drop-offs, and who needs coaching.',
  },
  { id: 'crm', label: 'CRM and integrations', blurb: 'CRM deal sync into Company Information, workspace knowledge ingest, and connection health.' },
  { id: 'onboarding', label: 'Onboarding and DNA health', blurb: 'Company Information completeness, gap priorities, and training readiness blockers.' },
];

/** `all` = org-wide; otherwise a Hatch course cohort id from GET /cohorts. */
export const ALL_TEAMS_ID = 'all';

/** Training tab: aggregate every enrolled program (all reps). */
export const ALL_COURSES_ID = 'all';

type AdminAnalyticsState = {
  section: AdminAnalyticsSection;
  selectedTeamId: string;
  compareMode: AnalyticsCompareMode;
  setSection: (section: AdminAnalyticsSection) => void;
  setSelectedTeamId: (id: string) => void;
  setCompareMode: (mode: AnalyticsCompareMode) => void;
};

export const useAdminAnalyticsStore = create<AdminAnalyticsState>((set) => ({
  section: 'team',
  selectedTeamId: ALL_TEAMS_ID,
  compareMode: 'prior_period',
  setSection: (section) => set({ section }),
  setSelectedTeamId: (selectedTeamId) => set({ selectedTeamId }),
  setCompareMode: (compareMode) => set({ compareMode }),
}));
