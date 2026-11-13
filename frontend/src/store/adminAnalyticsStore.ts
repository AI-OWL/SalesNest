import { create } from 'zustand';
import type { AnalyticsCompareMode } from '@/lib/analytics/analyticsDateRange';

export type AdminAnalyticsSection =
  | 'courses'
  | 'training-calls'
  | 'voice-delivery'
  | 'team'
  | 'crm'
  | 'onboarding';

/** Primary chrome tabs (IA). */
export const ADMIN_ANALYTICS_PRIMARY_TABS: {
  id: Extract<AdminAnalyticsSection, 'courses' | 'training-calls' | 'voice-delivery' | 'team'>;
  label: string;
  blurb: string;
}[] = [
  {
    id: 'courses',
    label: 'Courses',
    blurb: 'Hatch and Library progress: modules, certifications, ramp, and overdue work.',
  },
  {
    id: 'training-calls',
    label: 'Training Calls',
    blurb: 'Practice volume, process scores, frequency, and who is going cold.',
  },
  {
    id: 'voice-delivery',
    label: 'Voice Delivery',
    blurb: 'Deterministic acoustics: pace, fillers, talk ratio, latency, and more.',
  },
  {
    id: 'team',
    label: 'Team',
    blurb: 'Skill trends, practice completion, and reported revenue for the team.',
  },
];

/** Secondary / More sections. */
export const ADMIN_ANALYTICS_SECONDARY_SECTIONS: {
  id: Extract<AdminAnalyticsSection, 'crm' | 'onboarding'>;
  label: string;
  blurb: string;
}[] = [
  {
    id: 'crm',
    label: 'CRM and integrations',
    blurb: 'CRM deal sync into Company Information, workspace knowledge ingest, and connection health.',
  },
  {
    id: 'onboarding',
    label: 'Onboarding and DNA health',
    blurb: 'Company Information completeness, gap priorities, and training readiness blockers.',
  },
];

/** Full catalog for labels / deep links. */
export const ADMIN_ANALYTICS_SECTIONS: { id: AdminAnalyticsSection; label: string; blurb: string }[] = [
  ...ADMIN_ANALYTICS_PRIMARY_TABS,
  ...ADMIN_ANALYTICS_SECONDARY_SECTIONS,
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
