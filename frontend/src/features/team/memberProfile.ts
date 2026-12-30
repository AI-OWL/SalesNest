import type { OverviewKpis, RosterRep } from '@/components/workspace/AdminOverviewKpis';
import type { Skill } from './teamRoster';

export type ProfileMetric = { label: string; score: number; samples: number; delta: number | null };
export type ProfileTeam = { id: string; name: string; members: number; joined_at: string | null; created: boolean };
export type ProfileSession = {
  id: string;
  kind: 'roleplay' | 'course' | 'uploaded' | 'call';
  title: string;
  persona: string | null;
  difficulty: string | null;
  at: string;
  duration_seconds: number;
  score: number | null;
  flag: string | null;
  headline: string;
  summary: string;
  metrics: ProfileMetric[];
  strengths: string[];
  improvements: string[];
  objections: { objection: string; overcome: boolean; response: string; better: string }[];
};
export type ProfileModule = {
  title: string;
  status: 'completed' | 'in_progress' | 'not_started';
  completed_at: string | null;
  score: number | null;
  time_seconds: number;
};
export type ProfileCourse = {
  id: string;
  title: string;
  status: 'completed' | 'in_progress' | 'not_started' | 'overdue';
  assigned_at: string | null;
  due_at: string | null;
  completed_at: string | null;
  modules: ProfileModule[];
};
export type ProfileAssignment = {
  id: string;
  kind: 'roleplay' | 'course' | 'module' | 'task';
  title: string;
  source: string;
  status: 'completed' | 'open' | 'overdue';
  assigned_at: string;
  due_at: string | null;
  best_score: number | null;
};
export type MemberProfile = {
  job_title: string | null;
  hire_date: string | null;
  last_login: string | null;
  teams: ProfileTeam[];
  summary: RosterRep;
  practice_goal: number;
  target: number;
  objection: OverviewKpis['objection'];
  focus_skills: Skill[];
  practice_delta: number | null;
  call_delta: number | null;
  practice_seconds: number;
  skills: ProfileMetric[];
  sessions: ProfileSession[];
  courses: ProfileCourse[];
  assignments: ProfileAssignment[];
  goals: { year: number; month: number; sales: number; target: number }[];
  personal_goals: string[];
  focus_areas: string[];
  total_sessions: number;
  total_seconds: number;
  xp: number;
  level: number;
  streak: number;
  best_streak: number;
  achievements: { title: string; description: string; unlocked_at: string }[];
};

export const isCall = (s: ProfileSession) => s.kind === 'call' || s.kind === 'uploaded';

export function duration(seconds: number): string {
  if (seconds > 0 && seconds < 60) return `${Math.round(seconds)}s`;
  const mins = Math.round(seconds / 60);
  return mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

export function shortDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return '';
  const thisYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(thisYear ? {} : { year: 'numeric' }) });
}

export const pct = (part: number, whole: number) => (whole > 0 ? Math.min(100, Math.round((part / whole) * 100)) : 0);

export function courseProgress(c: ProfileCourse) {
  const total = c.modules.length;
  const done = c.status === 'completed' ? total : c.modules.filter((m) => m.status === 'completed').length;
  return { done, total, pct: c.status === 'completed' ? 100 : pct(done, total) };
}

const mean = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

/** Most practiced scenarios first. */
export function topScenarios(sessions: ProfileSession[], limit = 5) {
  const groups = new Map<string, ProfileSession[]>();
  for (const s of sessions) groups.set(s.title, [...(groups.get(s.title) ?? []), s]);
  return [...groups]
    .map(([title, rows]) => ({
      title,
      count: rows.length,
      score: mean(rows.flatMap((r) => (r.score == null ? [] : [r.score]))),
    }))
    .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title))
    .slice(0, limit);
}

/** One point per active day, oldest first. */
export function dailyTrend(sessions: ProfileSession[]) {
  const days = new Map<string, { at: number; practice: number[]; call: number[] }>();
  for (const s of sessions) {
    if (s.score == null) continue;
    const d = new Date(s.at);
    const key = d.toDateString();
    const day = days.get(key) ?? { at: new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), practice: [], call: [] };
    (isCall(s) ? day.call : day.practice).push(s.score);
    days.set(key, day);
  }
  return [...days.values()]
    .sort((a, b) => a.at - b.at)
    .map((d) => ({
      label: new Date(d.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      practice: mean(d.practice),
      call: mean(d.call),
    }));
}

export function objectionTotals(sessions: ProfileSession[]) {
  const all = sessions.flatMap((s) => s.objections);
  return { raised: all.length, overcome: all.filter((o) => o.overcome).length };
}
