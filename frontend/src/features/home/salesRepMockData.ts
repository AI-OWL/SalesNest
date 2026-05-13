import type { SkillRadarData } from '@/components/analytics/SkillRadar';
import type {
  ActivityData,
  GamificationSummary,
  LeaderboardEntry,
  UserActivityResponse,
} from '@/features/gamification/api';
import type { DashboardSessionItem } from '@/features/training/DashboardRecentSessions';
import type { ProgressOverview } from '@/features/hatch-learning/api';

/** Toggle to preview the sales rep dashboard with realistic fake data (no API writes). */
export const USE_MOCK_DATA = false;

type CoachingNudge = { message: string; action_label: string; action_href: string };

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatLocalDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function buildActivityDays(count: number): ActivityData[] {
  const end = new Date();
  const out: ActivityData[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(end);
    d.setDate(d.getDate() - i);
    const sessions = i % 4 === 0 ? 2 : i % 3 === 0 ? 1 : 0;
    out.push({
      date: formatLocalDateKey(d),
      level: sessions > 0 ? (sessions > 1 ? 4 : 3) : i % 11 === 0 ? 1 : 0,
      login: true,
      training_sessions: sessions,
      total_hours: sessions * 0.25,
    });
  }
  return out;
}

const activityDays = buildActivityDays(400);
const startDateStr = activityDays[activityDays.length - 1]?.date ?? formatLocalDateKey(new Date());
const endDateStr = activityDays[0]?.date ?? formatLocalDateKey(new Date());

const MOCK_USER_ID = '__SALES_REP_MOCK_SELF__';

const summary: GamificationSummary = {
  user_id: MOCK_USER_ID,
  xp_total: 4820,
  level: 3,
  xp_in_level: 320,
  xp_to_next: 800,
  streak_current: 5,
  streak_longest: 14,
  last_login_date: endDateStr,
  streak_ends_at: null,
  streak_week_days: [true, true, false, true, true, false, false],
  streak_was_reset: false,
  total_sessions: 36,
  average_score: 74,
  best_score: 92,
  rank: 4,
  xp_awarded: 0,
};

const skillRadar: SkillRadarData = {
  current: {
    empathy: 72,
    confidence: 78,
    objection_handling: 65,
    clarity: 81,
    pacing: 70,
    active_listening: 76,
    closing: 68,
    rapport: 74,
    calls_analyzed: 24,
    computed_at: new Date().toISOString(),
  },
  previous: null,
  history: [],
  tips: [],
};

const recentSessions: DashboardSessionItem[] = [
  {
    id: 'sess-mock-1',
    name: 'Acme Corp · discovery',
    company: 'Acme Corp',
    score: 82,
    xpEarned: 62,
    date: new Date().toISOString(),
    duration: 840,
    kind: 'lead',
  },
  {
    id: 'sess-mock-2',
    name: 'Scenario: pricing pushback',
    company: 'AI Practice',
    score: 71,
    xpEarned: 53,
    date: new Date(Date.now() - 86400000).toISOString(),
    duration: 620,
    kind: 'ai',
  },
  {
    id: 'sess-mock-3',
    name: 'Globex renewal',
    company: 'Globex',
    score: 68,
    xpEarned: 51,
    date: new Date(Date.now() - 86400000 * 3).toISOString(),
    duration: 900,
    kind: 'lead',
  },
];

const leaderboardEntries: LeaderboardEntry[] = [
  {
    user_id: 'u-rank-1',
    name: 'Jordan Lee',
    total_sessions: 120,
    average_score: 81,
    best_score: 96,
    xp_total: 12400,
    streak_current: 12,
    rank: 1,
    previous_rank: 1,
  },
  {
    user_id: 'u-rank-2',
    name: 'Sam Rivera',
    total_sessions: 98,
    average_score: 77,
    best_score: 91,
    xp_total: 9800,
    streak_current: 8,
    rank: 2,
    previous_rank: 3,
  },
  {
    user_id: 'u-rank-3',
    name: 'Alex Chen',
    total_sessions: 72,
    average_score: 75,
    best_score: 89,
    xp_total: 6200,
    streak_current: 5,
    rank: 3,
    previous_rank: 2,
  },
  {
    user_id: MOCK_USER_ID,
    name: 'You',
    total_sessions: 36,
    average_score: 74,
    best_score: 92,
    xp_total: 4820,
    streak_current: 5,
    rank: 4,
    previous_rank: 4,
  },
  {
    user_id: 'u-rank-5',
    name: 'Taylor Kim',
    total_sessions: 28,
    average_score: 69,
    best_score: 85,
    xp_total: 3100,
    streak_current: 2,
    rank: 5,
    previous_rank: 6,
  },
];

const activityForStreak: UserActivityResponse = {
  activities: activityDays,
  total_active_days: 156,
  max_streak: 21,
  current_streak: 5,
  start_date: startDateStr,
  end_date: endDateStr,
};

const learnProgress: ProgressOverview = {
  enrollment_id: 'enr-mock-1',
  course_id: 'course-mock-1',
  course_title: 'Enterprise Sales Foundations',
  course_description: 'Mock course for demos.',
  status: 'active',
  modules: [
    {
      id: 'mod-mock-1',
      title: 'Opening & rapport',
      description: null,
      order_index: 0,
      is_required: true,
      has_milestone_call: true,
      has_assessment_quiz: false,
      status: 'in_progress',
      progress_status: 'in_progress',
      blocks_completed: 3,
      blocks_total: 8,
    },
    {
      id: 'mod-mock-2',
      title: 'Discovery questioning',
      description: null,
      order_index: 1,
      is_required: true,
      has_milestone_call: false,
      has_assessment_quiz: true,
      status: 'not_started',
      progress_status: 'not_started',
      blocks_completed: 0,
      blocks_total: 6,
    },
  ],
  completed_modules: 0,
  total_modules: 2,
  progress_percent: 38,
  total_time_spent_seconds: 4200,
};

const coachingNudge: CoachingNudge = {
  message: 'Run one full discovery block before your next live call.',
  action_label: 'Start practice',
  action_href: '/training',
};

export const SALES_REP_MOCK_DATA = {
  summary,
  skillRadar,
  recentSessions,
  leaderboardEntries,
  activityForStreak,
  learnProgress,
  coachingNudge,
};

export const SALES_REP_MOCK_USER_ID = MOCK_USER_ID;
