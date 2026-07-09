/**
 * Gamification API Client
 */
import { authFetch } from '@/lib/api/authFetch';

export interface GamificationSummary {
  user_id: string;
  xp_total: number;
  level: number;
  xp_in_level: number;
  xp_to_next: number;
  streak_current: number;
  streak_longest: number;
  last_login_date: string | null;
  streak_ends_at: string | null;  // ISO datetime; streak expires if no activity by then
  streak_week_days?: boolean[];
  streak_was_reset?: boolean;
  total_sessions: number;
  average_score: number;
  best_score: number;
  rank: number | null;
  xp_awarded?: number; // XP awarded in this request (for notifications)
}

export interface AchievementItem {
  code: string;
  title: string;
  description: string;
  rarity: string;
  category: string;
  icon: string | null;
  xp_reward: number;
  unlocked: boolean;
  unlocked_at: string | null;
  progress: number;
  max_progress: number;
  criteria: Record<string, any>;
}

export interface LeaderboardEntry {
  user_id: string;
  name: string;
  total_sessions: number;
  average_score: number;
  best_score: number;
  xp_total: number;
  streak_current: number;
  rank: number;
  previous_rank: number | null;
}

export interface XpTimeseriesPoint {
  date: string;
  xp: number;
}

export interface ActivityData {
  date: string;
  level: number; // 0-4: 0=no activity, 1=login only, 2=light, 3=medium, 4=heavy
  login: boolean;
  training_sessions: number;
  total_hours: number;
}

export interface UserActivityResponse {
  activities: ActivityData[];
  total_active_days: number;
  max_streak: number;
  current_streak: number;
  start_date: string;
  end_date: string;
}

/**
 * Register daily login (awards XP). Practice streak is updated from scored voice training.
 */
export async function registerLogin(): Promise<GamificationSummary> {
  const result = await authFetch<GamificationSummary>(`/api/gamification/login`, {
    method: 'POST',
  });
  if (result.error || !result.data) {
    throw new Error(result.error || 'Failed to register login');
  }
  return result.data;
}

/**
 * Get user's gamification summary
 */
export async function getMyGamification(): Promise<GamificationSummary> {
  const result = await authFetch<GamificationSummary>(`/api/gamification/me`);
  if (result.error || !result.data) {
    throw new Error(result.error || 'Failed to fetch gamification data');
  }
  return result.data;
}

/**
 * Get XP time-series data
 */
export async function getXpTimeseries(days: number = 30): Promise<XpTimeseriesPoint[]> {
  const result = await authFetch<XpTimeseriesPoint[]>(`/api/gamification/xp/timeseries?days=${days}`);
  if (result.error || !result.data) {
    throw new Error(result.error || 'Failed to fetch XP timeseries');
  }
  return result.data;
}

/**
 * Get user achievements
 */
export async function getAchievements(): Promise<AchievementItem[]> {
  const result = await authFetch<AchievementItem[]>(`/api/gamification/achievements`);
  if (result.error || !result.data) {
    throw new Error(result.error || 'Failed to fetch achievements');
  }
  return result.data;
}

export async function getTeamLeaderboard(limit: number = 50): Promise<LeaderboardEntry[]> {
  const result = await authFetch<LeaderboardEntry[]>(
    `/api/gamification/leaderboard/team?limit=${limit}`,
  );
  if (result.error || !result.data) {
    throw new Error(result.error || 'Failed to fetch team leaderboard');
  }
  return result.data;
}

/**
 * Get leaderboard
 */
export async function getLeaderboard(limit: number = 50): Promise<LeaderboardEntry[]> {
  const result = await authFetch<LeaderboardEntry[]>(`/api/gamification/leaderboard?limit=${limit}`);
  if (result.error || !result.data) {
    throw new Error(result.error || 'Failed to fetch leaderboard');
  }
  return result.data;
}

/**
 * Get user activity data for heatmap
 */
export async function getUserActivity(days: number = 365): Promise<UserActivityResponse> {
  const result = await authFetch<UserActivityResponse>(`/api/gamification/activity?days=${days}`);
  if (result.error || !result.data) {
    throw new Error(result.error || 'Failed to fetch activity data');
  }
  return result.data;
}

/**
 * Get another user's profile
 */
export async function getUserProfile(userId: string): Promise<GamificationSummary> {
  const result = await authFetch<GamificationSummary>(`/api/gamification/user/${userId}`);
  if (result.error || !result.data) {
    throw new Error(result.error || 'Failed to fetch user profile');
  }
  return result.data;
}

/**
 * Get another user's achievements
 */
export async function getUserAchievements(userId: string): Promise<AchievementItem[]> {
  const result = await authFetch<AchievementItem[]>(`/api/gamification/user/${userId}/achievements`);
  if (result.error || !result.data) {
    throw new Error(result.error || 'Failed to fetch user achievements');
  }
  return result.data;
}

/**
 * API wrapper object for easier imports
 */
export const gamificationApi = {
  login: registerLogin,
  me: getMyGamification,
  xpTimeseries: getXpTimeseries,
  achievements: getAchievements,
  leaderboard: getLeaderboard,
  teamLeaderboard: getTeamLeaderboard,
  activity: getUserActivity,
  getUserProfile,
  getUserAchievements,
};
