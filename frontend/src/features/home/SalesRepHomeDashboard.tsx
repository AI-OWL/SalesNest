'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crosshair,
  Flame,
  LineChart,
  ListChecks,
  Play,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Trophy,
  Video,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/store/authStore';
import { displayNameFromAuth } from '@/lib/utils/display';
import { useGamificationStore } from '@/store/gamificationStore';
import { api, authFetch } from '@/lib/api/authFetch';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { mapRawTrainingSessionToDashboardItem, type DashboardSessionItem } from '@/features/training/DashboardRecentSessions';
import { getTrainingDashboard } from '@/features/training/api';
import { trainingDashboardQueryKey, TRAINING_DASHBOARD_STALE_MS } from '@/features/training/dashboardQuery';
import { buildDashboardCoachingBrief, getWeakestSkill } from '@/features/home/homeDashboardInsights';
import { getUserActivity, getLeaderboard, type ActivityData, type LeaderboardEntry } from '@/features/gamification/api';
import { getProgress, type ModuleSummary } from '@/features/hatch-learning/api';
import type { SkillRadarData } from '@/components/analytics/SkillRadar';
import { cn } from '@/lib/utils';
import { SALES_REP_MOCK_DATA, SALES_REP_MOCK_USER_ID, USE_MOCK_DATA } from '@/features/home/salesRepMockData';

/* ─── constants ─────────────────────────────────────────────────────────── */
const DASHBOARD_LB_LIMIT = 12;
const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const LEVEL_NAMES: Record<number, string> = {
  1: 'Rookie', 2: 'Prospector', 3: 'Qualifier', 4: 'Sales Specialist',
  5: 'Account Executive', 6: 'Sales Pro', 7: 'Enterprise Closer', 8: 'Sales Legend',
};

/* ─── violet secondary token ─────────────────────────────────────────────── */
const V = {
  bg: 'rgba(127,119,221,0.1)',
  border: 'rgba(127,119,221,0.25)',
  color: '#a78bfa',
  strong: '#7F77DD',
  tag: { background: 'rgba(127,119,221,0.12)', color: '#a78bfa', border: '1px solid rgba(127,119,221,0.25)' },
};

/* ─── date helpers ───────────────────────────────────────────────────────── */
function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
function localDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
function getMondayOfWeek(ref: Date): Date {
  const d = startOfLocalDay(ref);
  const dow = d.getDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  d.setDate(d.getDate() + diff);
  return d;
}
function homeLbRowFromEntry(e: LeaderboardEntry) {
  return {
    name: e.name || e.user_id || 'User',
    xp: e.xp_total ?? 0,
    rank: e.rank ?? 0,
    user_id: e.user_id != null ? String(e.user_id) : undefined,
  };
}
function initialsFromName(name: string): string {
  const s = name.trim().split(/\s+/).filter(Boolean).map((w) => w[0]).join('').toUpperCase().slice(0, 2);
  return s || '?';
}

/* ─── score colour ───────────────────────────────────────────────────────── */
function scoreColor(score: number | null | undefined): string {
  if (score == null) return 'var(--sn-text-2)';
  if (score >= 80) return '#22c55e';
  if (score >= 65) return '#f59e0b';
  return '#ef4444';
}
function scoreBg(score: number | null | undefined): string {
  if (score == null) return 'rgba(148,163,184,0.12)';
  if (score >= 80) return 'rgba(34,197,94,0.12)';
  if (score >= 65) return 'rgba(245,158,11,0.12)';
  return 'rgba(239,68,68,0.12)';
}
function scoreTrendBarFill(score: number): string {
  if (score >= 80) return 'rgba(34,197,94,0.95)';
  if (score >= 65) return 'hsl(var(--primary))';
  return 'rgba(239,68,68,0.95)';
}
function hoursLeftToday(): number {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  return Math.max(0, Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60)));
}

/* ─── skill bar fill — violet for mid range ─────────────────────────────── */
function skillBarFill(value: number): string {
  if (value >= 75) return '#22c55e';
  if (value >= 55) return V.strong;   // violet — developing
  return '#ef4444';
}
function skillValueColor(value: number): string {
  if (value >= 75) return '#22c55e';
  if (value >= 55) return V.color;
  return '#ef4444';
}

const DAILY_CHALLENGE_MOCK = {
  completed: false,
  xp_reward: 150,
  title: 'Cold open — no warm-up',
  description: 'Jump straight into a cold outbound scenario with no context clues.',
  attempts_remaining: 2,
} as const;

type DailyChallengeStatus = {
  completed: boolean;
  xp_reward: number;
  title?: string;
  description?: string;
  attempts_remaining?: number;
};

/* ─── types ──────────────────────────────────────────────────────────────── */
type CoachingNudge = { message: string; action_label: string; action_href: string };
type LayoutVariant = 'home' | 'hatch';

/* ─── style tokens ───────────────────────────────────────────────────────── */
const S = {
  cardHead: {
    padding: '14px 20px 0',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: '10px',
  } as React.CSSProperties,
  cardBody: {
    padding: '0 20px 16px',
  } as React.CSSProperties,
  eyebrow: {
    fontSize: '9px',
    fontWeight: 700,
    letterSpacing: '.16em',
    textTransform: 'uppercase' as const,
    color: 'rgba(148,163,184,0.5)',
    marginBottom: '2px',
  } as React.CSSProperties,
  sectionTitle: {
    fontSize: '15px',
    fontWeight: 600,
    color: '#e2e8f0',
    lineHeight: 1.3,
  } as React.CSSProperties,
  cardLink: {
    fontSize: '11px',
    color: 'rgba(148,163,184,0.5)',
    cursor: 'pointer',
    background: 'none',
    border: 'none',
    padding: 0,
  } as React.CSSProperties,
  sectionIcon: {
    width: '28px',
    height: '28px',
    borderRadius: '8px',
    background: 'hsl(var(--primary) / 0.12)',
    border: '1px solid hsl(var(--primary) / 0.2)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    color: 'hsl(var(--primary))',
  } as React.CSSProperties,
  // violet variant for section icon
  sectionIconViolet: {
    width: '28px',
    height: '28px',
    borderRadius: '8px',
    background: V.bg,
    border: `1px solid ${V.border}`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    color: V.color,
  } as React.CSSProperties,
  pill: (variant: 'streak-ok' | 'streak-bad' | 'xp' | 'rank') => {
    const map = {
      'streak-ok': { bg: 'rgba(251,146,60,0.12)', color: '#fb923c', border: 'rgba(251,146,60,0.3)' },
      'streak-bad': { bg: 'rgba(239,68,68,0.12)', color: '#ef4444', border: 'rgba(239,68,68,0.3)' },
      'xp': { bg: 'hsl(var(--primary) / 0.1)', color: 'hsl(var(--primary))', border: 'hsl(var(--primary) / 0.3)' },
      'rank': { bg: 'rgba(255,255,255,0.05)', color: '#94a3b8', border: 'rgba(255,255,255,0.12)' },
    };
    const c = map[variant];
    return {
      display: 'inline-flex', alignItems: 'center', gap: '6px',
      fontSize: '12px', fontWeight: 600, padding: '7px 14px',
      borderRadius: '20px', border: `1px solid ${c.border}`,
      background: c.bg, color: c.color,
    } as React.CSSProperties;
  },
};

/* ── Card wrapper ────────────────────────────────────────────────────────── */
function PCard({ children, style, className }: { children: React.ReactNode; style?: React.CSSProperties; className?: string }) {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border border-border/80 bg-card/90 text-card-foreground shadow-none backdrop-blur-sm',
        className,
      )}
      style={style}
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/12 to-transparent"
        aria-hidden
      />
      {children}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════ */
export function SalesRepHomeDashboard({ layout = 'home' }: { layout?: LayoutVariant }) {
  const router = useRouter();
  const { user, profile, session, initialized: authInitialized } = useAuthStore();
  const { summary: storeSummary, initialize: initGam, initialized: gamInitialized } = useGamificationStore();

  const [homeLeadsMap, setHomeLeadsMap] = useState<Map<string, Record<string, unknown>>>(() => new Map());
  const [streakWeekOffset, setStreakWeekOffset] = useState(0);
  const [nudge, setNudge] = useState<CoachingNudge | null>(null);

  useEffect(() => {
    if (authInitialized && user && session && !gamInitialized) void initGam();
  }, [authInitialized, user, session, gamInitialized, initGam]);

  /* ── queries ── */
  const { data: activityForStreakQuery, isLoading: activityLoading } = useQuery({
    queryKey: ['gamification-activity', 'salesrep-streak'],
    queryFn: () => getUserActivity(400),
    staleTime: TRAINING_DASHBOARD_STALE_MS,
    enabled: !!user,
  });

  const { data: skillRadarQuery, isLoading: skillRadarLoading } = useQuery<SkillRadarData | null>({
    queryKey: ['skill-radar', 'salesrep'],
    queryFn: async () => {
      const r = await authFetch<SkillRadarData>('/api/analytics/skill-radar');
      if (r.error || !r.data) return null;
      return r.data;
    },
    staleTime: TRAINING_DASHBOARD_STALE_MS,
  });

  const { data: trainingDash, isPending: trainingDashPending } = useQuery({
    queryKey: trainingDashboardQueryKey(user?.id),
    queryFn: ({ signal }) => getTrainingDashboard(signal),
    staleTime: TRAINING_DASHBOARD_STALE_MS,
    enabled: Boolean(user?.id && authInitialized),
  });

  const { data: learnProgressQuery, isLoading: learnProgressLoading } = useQuery({
    queryKey: ['hatch-learn-progress', 'salesrep-home'],
    queryFn: async () => {
      const res = await getProgress();
      if (res.status === 404 || (res.error && res.error.includes('No active enrollment'))) return null;
      if (res.error) throw new Error(res.error);
      return res.data;
    },
    staleTime: 60_000,
    enabled: authInitialized,
  });

  const { data: dailyChallengeQuery, isLoading: dailyChallengeLoading } = useQuery({
    queryKey: ['daily-challenge-status'],
    queryFn: async () => {
      const r = await authFetch<DailyChallengeStatus>('/api/gamification/daily-challenge');
      if (r.error || !r.data) return null;
      return r.data;
    },
    staleTime: 60_000,
    enabled: authInitialized && !USE_MOCK_DATA,
  });

  const rawHomeSessions = useMemo(() => {
    const arr = trainingDash?.recent_sessions;
    if (!Array.isArray(arr)) return [] as Record<string, unknown>[];
    return arr.slice(0, 5) as Record<string, unknown>[];
  }, [trainingDash?.recent_sessions]);

  useEffect(() => {
    if (!rawHomeSessions.length) { setHomeLeadsMap(new Map()); return; }
    const leadIds = [...new Set(rawHomeSessions.filter((row) => row.lead_id != null && String(row.lead_id).trim() !== '').map((row) => String(row.lead_id)))];
    if (!leadIds.length) { setHomeLeadsMap(new Map()); return; }
    let cancelled = false;
    void (async () => {
      try {
        const batch = await api.get<{ leads?: Record<string, Record<string, unknown>> }>(`/api/intelligence/leads/batch?ids=${leadIds.join(',')}`);
        if (cancelled) return;
        const m = new Map<string, Record<string, unknown>>();
        Object.entries(batch.data?.leads ?? {}).forEach(([id, row]) => m.set(id, row));
        setHomeLeadsMap(m);
      } catch { if (!cancelled) setHomeLeadsMap(new Map()); }
    })();
    return () => { cancelled = true; };
  }, [rawHomeSessions]);

  const recentSessionsFromApi: DashboardSessionItem[] = useMemo(
    () => rawHomeSessions.map((s) => mapRawTrainingSessionToDashboardItem(s, homeLeadsMap)),
    [rawHomeSessions, homeLeadsMap],
  );

  const recentSessions: DashboardSessionItem[] = USE_MOCK_DATA
    ? SALES_REP_MOCK_DATA.recentSessions
    : recentSessionsFromApi;

  const trendScores = useMemo(
    () =>
      [...recentSessions]
        .reverse()
        .map((s) => s.score)
        .filter((s): s is number => s != null),
    [recentSessions],
  );

  const dailyChallenge: DailyChallengeStatus | null = USE_MOCK_DATA
    ? { ...DAILY_CHALLENGE_MOCK }
    : dailyChallengeQuery ?? null;
  const dailyChallengePending = USE_MOCK_DATA ? false : dailyChallengeLoading;

  const { data: leaderboardEntriesRaw = [], isPending: leaderboardPending } = useQuery({
    queryKey: ['gamification-leaderboard', 'salesrep', DASHBOARD_LB_LIMIT],
    queryFn: () => getLeaderboard(DASHBOARD_LB_LIMIT),
    enabled: Boolean(user?.id && authInitialized && session && gamInitialized),
    staleTime: TRAINING_DASHBOARD_STALE_MS,
  });

  const summary = USE_MOCK_DATA
    ? { ...SALES_REP_MOCK_DATA.summary, user_id: String(user?.id ?? SALES_REP_MOCK_DATA.summary.user_id) }
    : storeSummary;

  const activityForStreak = USE_MOCK_DATA ? SALES_REP_MOCK_DATA.activityForStreak : activityForStreakQuery;
  const skillRadar = USE_MOCK_DATA ? SALES_REP_MOCK_DATA.skillRadar : skillRadarQuery;
  const learnProgress = USE_MOCK_DATA ? SALES_REP_MOCK_DATA.learnProgress : learnProgressQuery;

  const leaderboardEntries = useMemo(() => {
    const base = USE_MOCK_DATA ? SALES_REP_MOCK_DATA.leaderboardEntries : leaderboardEntriesRaw;
    if (!USE_MOCK_DATA || !user?.id) return base;
    return base.map((e) =>
      e.user_id === SALES_REP_MOCK_USER_ID ? { ...e, user_id: String(user.id) } : e,
    );
  }, [USE_MOCK_DATA, leaderboardEntriesRaw, user?.id]);

  useEffect(() => {
    if (!learnProgressQuery?.total_modules) return;
    let cancelled = false;
    void (async () => {
      const res = await api.get<CoachingNudge>('/api/hatch/coaching-nudge');
      if (cancelled || res.error || !res.data) return;
      setNudge(res.data);
    })();
    return () => { cancelled = true; };
  }, [learnProgressQuery?.total_modules]);

  /* ── derived values ── */
  const currentUserId = user?.id != null ? String(user.id) : null;
  const authDisplay = user != null ? displayNameFromAuth(user, profile) : 'there';
  const displayName = authDisplay === 'there' ? user?.email?.split('@')[0] || 'User' : authDisplay;
  const firstName = displayName.split(/\s+/)[0];

  const organizationLine = useMemo(() => {
    const p = profile as Record<string, unknown> | null | undefined;
    const meta = user?.user_metadata as Record<string, unknown> | undefined;
    const org = (p && typeof p.organization_name === 'string' && p.organization_name.trim()) || (p && typeof p.org_name === 'string' && p.org_name.trim()) || (typeof meta?.organization_name === 'string' && meta.organization_name.trim()) || '';
    const industry = (p && typeof p.industry === 'string' && p.industry.trim()) || (typeof meta?.industry === 'string' && meta.industry.trim()) || '';
    if (org && industry) return `${org} · ${industry}`;
    if (org) return org;
    if (industry) return industry;
    return null;
  }, [profile, user?.user_metadata]);

  const totalXP = summary?.xp_total ?? 0;
  const totalSessions = summary?.total_sessions ?? 0;
  const avgScore = summary?.average_score ?? 0;
  const rank = summary?.rank ?? 0;
  const streak = summary?.streak_current ?? 0;
  const level = summary?.level ?? 1;
  const currentXP = summary?.xp_in_level ?? 0;
  const xpToNext = summary?.xp_to_next ?? 100;
  const xpPercent = xpToNext > 0 ? (currentXP / xpToNext) * 100 : 0;
  const levelTierName = LEVEL_NAMES[level] ?? null;
  const callsAnalyzed = skillRadar?.current?.calls_analyzed ?? 0;
  const skillAverage = skillRadar?.current && callsAnalyzed > 0
    ? Math.round((skillRadar.current.empathy + skillRadar.current.confidence + skillRadar.current.objection_handling + skillRadar.current.clarity + skillRadar.current.pacing + skillRadar.current.active_listening + skillRadar.current.closing + skillRadar.current.rapport) / 8)
    : avgScore > 0 ? Math.round(avgScore) : 0;
  const weakestSkill = useMemo(() => (callsAnalyzed > 0 && skillRadar?.current ? getWeakestSkill(skillRadar.current) : null), [callsAnalyzed, skillRadar]);
  const coachingBrief = useMemo(() => buildDashboardCoachingBrief({ callsAnalyzed, skillAverage, weakest: weakestSkill, totalSessions, avgScore, rank, streak, recentSessions: recentSessions.slice(0, 3) }), [callsAnalyzed, skillAverage, weakestSkill, totalSessions, avgScore, rank, streak, recentSessions]);

  const activityByDate = useMemo(() => {
    const map = new Map<string, ActivityData>();
    activityForStreak?.activities?.forEach((a) => map.set(a.date, a));
    return map;
  }, [activityForStreak?.activities]);

  const todayStart = startOfLocalDay(new Date());
  const thisWeekMonday = getMondayOfWeek(todayStart);
  const maxStreakWeekOffset = useMemo(() => {
    const startStr = activityForStreak?.start_date;
    if (!startStr) return 104;
    const firstMonday = getMondayOfWeek(new Date(`${startStr}T12:00:00`));
    const diffMs = thisWeekMonday.getTime() - firstMonday.getTime();
    return Math.max(0, Math.floor(diffMs / (7 * 24 * 60 * 60 * 1000)));
  }, [activityForStreak?.start_date, thisWeekMonday]);

  useEffect(() => {
    if (streakWeekOffset > maxStreakWeekOffset) setStreakWeekOffset(maxStreakWeekOffset);
  }, [maxStreakWeekOffset, streakWeekOffset]);

  const viewMonday = useMemo(() => {
    const d = new Date(thisWeekMonday);
    d.setDate(d.getDate() - streakWeekOffset * 7);
    return d;
  }, [thisWeekMonday, streakWeekOffset]);

  const summaryStreakDays = summary?.streak_week_days;
  const useSummaryStreakWeek = streakWeekOffset === 0 && Array.isArray(summaryStreakDays) && summaryStreakDays.length === 7;

  const streakWeek = DAY_LABELS.map((label, i) => {
    const cellDate = new Date(viewMonday);
    cellDate.setDate(cellDate.getDate() + i);
    const key = localDateKey(cellDate);
    const act = activityByDate.get(key);
    let isActive: boolean;
    if (useSummaryStreakWeek && summaryStreakDays) {
      isActive = !!summaryStreakDays[i];
    } else {
      isActive = (act?.level ?? 0) > 0;
    }
    const isToday = streakWeekOffset === 0 && cellDate.getTime() === todayStart.getTime();
    const isFuture = cellDate.getTime() > todayStart.getTime();
    return { label, isActive, isToday, isFuture };
  });

  const streakWeekTitle = streakWeekOffset === 0 ? 'This week' : streakWeekOffset === 1 ? 'Last week' : (() => {
    const sun = new Date(viewMonday);
    sun.setDate(sun.getDate() + 6);
    const o: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
    return `${viewMonday.toLocaleDateString('en-US', o)} – ${sun.toLocaleDateString('en-US', o)}`;
  })();

  const canStreakWeekPrev = streakWeekOffset < maxStreakWeekOffset;
  const canStreakWeekNext = streakWeekOffset > 0;
  const streakWeekActiveCount = streakWeek.filter((d) => d.isActive).length;
  const streakAtRisk = streak === 0;

  const streakMessage = useMemo(() => {
    if (streakWeekOffset !== 0) return 'Past weeks show when you logged practice — use the arrows to compare your rhythm.';
    if (streakWeekActiveCount === 0) return 'Light up a day with any scored session to build momentum and extend your streak multiplier.';
    if (streakWeekActiveCount < 3) return 'Aim for three active days this week to lock a stronger habit loop.';
    if (streakWeekActiveCount < 5) return 'Great rhythm — add one more quality rep while you still have runway this week.';
    return 'You are on a tear — keep recovery in mind so scores stay high.';
  }, [streakWeekOffset, streakWeekActiveCount]);

  const leaderboardTop = useMemo(() => leaderboardEntries.map(homeLbRowFromEntry), [leaderboardEntries]);

  const latestSession = recentSessions[0];
  const replayMoments = useMemo(() => {
    if (!latestSession) return [];
    const t = new Date(latestSession.date);
    const timeStr = t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    const s = latestSession.score;
    return [
      { t: '0:00', label: 'Call opened', kind: 'neutral' as const },
      { t: 'Mid-call', label: s && s >= 70 ? 'Solid discovery beat' : 'Objection surfaced', kind: s && s >= 70 ? 'ok' as const : 'warn' as const },
      { t: timeStr, label: s != null ? `Wrap & score — ${s}%` : 'Session complete', kind: s != null && s >= 70 ? 'ok' as const : 'neutral' as const },
    ];
  }, [latestSession]);

  const continueModule = useMemo((): { title: string; href: string; pct: number; status: string } | null => {
    if (!learnProgress?.modules?.length) return null;
    const ordered = [...learnProgress.modules].sort((a, b) => a.order_index - b.order_index);
    const inProg = ordered.find((m) => m.progress_status?.toLowerCase().replace(/-/g, '_') === 'in_progress' || m.status?.toLowerCase() === 'in_progress');
    if (inProg) {
      const ext = inProg as ModuleSummary;
      const c = ext.blocks_completed ?? 0;
      const tot = ext.blocks_total ?? 0;
      const pct = tot > 0 ? Math.min(100, Math.round((100 * c) / tot)) : 0;
      return { title: inProg.title, href: `/hatch/learn/modules/${inProg.id}`, pct, status: 'in_progress' };
    }
    const next = ordered.find((m) => { const s = m.progress_status?.toLowerCase().replace(/-/g, '_') || ''; return s === 'not_started' || s === 'locked'; });
    if (next) return { title: next.title, href: `/hatch/learn/modules/${next.id}`, pct: 0, status: 'not_started' };
    return null;
  }, [learnProgress?.modules]);

  const assignmentRows = useMemo(() => {
    if (!learnProgress?.modules?.length) return [];
    return [...learnProgress.modules]
      .filter((m) => {
        const s = m.progress_status?.toLowerCase().replace(/-/g, '_') || '';
        if (s === 'completed') return false;
        return s === 'in_progress' || s === 'not_started' || s === 'locked' || m.status?.toLowerCase() === 'in_progress' || m.status?.toLowerCase() === 'not_started';
      })
      .sort((a, b) => a.order_index - b.order_index)
      .map((m) => {
        const s = m.progress_status?.toLowerCase().replace(/-/g, '_') || '';
        const inProg = s === 'in_progress' || m.status === 'in_progress';
        const high = m.is_required && inProg;
        const med = m.is_required && !inProg;
        return { id: m.id, title: m.title, href: `/hatch/learn/modules/${m.id}`, urgency: high ? ('high' as const) : med ? ('med' as const) : ('low' as const), inProg, isRequired: m.is_required };
      });
  }, [learnProgress?.modules]);

  const nudgeEffective = USE_MOCK_DATA ? SALES_REP_MOCK_DATA.coachingNudge : nudge;
  const aiDirectiveTitle = nudgeEffective?.message?.trim() ? nudgeEffective.message : coachingBrief.headline;
  const mainReady =
    USE_MOCK_DATA ||
    (gamInitialized && !trainingDashPending && !skillRadarLoading && !activityLoading && !leaderboardPending);

  const skillBars: { label: string; value: number }[] = skillRadar?.current && callsAnalyzed > 0
    ? [
        { label: 'Discovery', value: skillRadar.current.active_listening },
        { label: 'Rapport', value: skillRadar.current.rapport },
        { label: 'Confidence', value: skillRadar.current.confidence },
        { label: 'Objection handling', value: skillRadar.current.objection_handling },
        { label: 'Closing', value: skillRadar.current.closing },
        { label: 'Clarity', value: skillRadar.current.clarity },
      ].sort((a, b) => b.value - a.value)
    : [];

  if (!authInitialized) return <Skeleton className="mt-6 h-[480px] w-full rounded-2xl" />;

  const shellClass = layout === 'home'
    ? 'sn-dashboard sn-dashboard-readable relative flex min-h-full flex-1 flex-col overflow-x-hidden bg-background not-italic font-sans'
    : 'min-h-0 min-w-0 flex-1';

  return (
    <div className={cn(shellClass, 'sn-salesrep-dashboard')}>
      <div className={layout === 'home'
        ? 'relative mx-auto flex w-full max-w-[min(100%,90rem)] flex-1 flex-col px-4 pb-14 pt-7 sm:px-6 sm:pt-9 md:px-8'
        : 'flex min-h-0 flex-1 flex-col px-4 pb-8 pt-4 sm:px-6'
      }>

        {/* ── Header ─────────────────────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col gap-4 border-b border-border/30 pb-7 lg:flex-row lg:items-end lg:justify-between"
        >
          <div className="min-w-0 max-w-2xl space-y-2">
            {organizationLine && (
              <p className="text-sm font-medium text-muted-foreground">{organizationLine}</p>
            )}
            <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Hey, {firstName} 👋
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              A focused home for practice, learning, and what to do next — one calm surface, no noise.
            </p>
          </div>

          {mainReady ? (
            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <div style={S.pill(streakAtRisk ? 'streak-bad' : 'streak-ok')}>
                <Flame className="h-3.5 w-3.5 shrink-0" />
                {streakAtRisk ? 'Streak at risk' : `${streak}d streak`}
              </div>
              <div style={S.pill('xp')}>
                <Zap className="h-3.5 w-3.5 shrink-0" />
                {totalXP.toLocaleString()} XP
              </div>
              {rank > 0 && (
                <div style={S.pill('rank')}>
                  <Trophy className="h-3.5 w-3.5 shrink-0" />
                  #{rank}
                </div>
              )}
            </div>
          ) : <Skeleton className="h-10 w-56 rounded-full" />}
        </motion.div>

        {/* ── Level bar — violet gradient ── */}
        <div className="mt-5 w-full min-w-0">
          <div className="rounded-xl border border-border/80 bg-card/90 px-4 py-3 shadow-none backdrop-blur-sm sm:rounded-2xl">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="text-xs font-semibold text-foreground">
                {levelTierName ? `Level ${level} — ${levelTierName}` : `Level ${level}`}
              </span>
              <span className="text-xs tabular-nums text-muted-foreground">
                {currentXP.toLocaleString()} / {xpToNext.toLocaleString()} XP to next
              </span>
            </div>
            {/* gradient bar: primary blue → violet */}
            <div style={{ height: '5px', background: 'rgba(255,255,255,0.07)', borderRadius: '3px', overflow: 'hidden' }}>
              <div style={{
                height: '100%',
                width: `${xpPercent}%`,
                borderRadius: '3px',
                background: `linear-gradient(90deg, hsl(var(--primary)), ${V.strong})`,
                transition: 'width 0.6s ease-out',
              }} />
            </div>
          </div>
        </div>

        {/* ── Skeleton ── */}
        {!mainReady && (
          <div className="mt-6 space-y-4">
            <Skeleton className="h-32 w-full rounded-2xl" />
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 sm:gap-4">
              {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-[5.5rem] rounded-2xl" />)}
            </div>
            <Skeleton className="h-48 w-full rounded-2xl" />
          </div>
        )}

        {mainReady && (
          <div className="mt-8 space-y-6">

            {/* ── Stat row — Sessions uses violet ── */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.05 }}
              className="grid grid-cols-2 gap-3 sm:grid-cols-4"
            >
              {([
                { label: 'Total XP', value: totalXP.toLocaleString(), Icon: Zap, color: 'hsl(var(--primary))', bg: 'hsl(var(--primary) / 0.12)' },
                { label: 'Avg Score', value: skillAverage > 0 ? `${skillAverage}%` : avgScore > 0 ? `${Math.round(avgScore)}%` : '—', Icon: Crosshair, color: '#38bdf8', bg: 'rgba(56,189,248,0.12)' },
                // Sessions → violet
                { label: 'Sessions', value: String(totalSessions), Icon: BarChart3, color: V.color, bg: V.bg },
                { label: 'Team rank', value: rank > 0 ? `#${rank}` : '—', Icon: Trophy, color: '#fbbf24', bg: 'rgba(251,191,36,0.12)' },
              ] as { label: string; value: string; Icon: LucideIcon; color: string; bg: string }[]).map(({ label, value, Icon, color, bg }) => (
                <div
                  key={label}
                  className="relative overflow-hidden rounded-2xl border border-border/80 bg-card/90 p-[14px] shadow-none backdrop-blur-sm"
                >
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/35 to-transparent" aria-hidden />
                  <div style={{ width: '24px', height: '24px', borderRadius: '8px', background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '6px', color }}>
                    <Icon className="h-3 w-3" strokeWidth={1.75} />
                  </div>
                  <div style={{ fontSize: '9px', fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(148,163,184,0.5)', marginBottom: '4px' }}>{label}</div>
                  <div style={{ fontSize: '22px', fontWeight: 600, color: '#e2e8f0', lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
                </div>
              ))}
            </motion.div>

            {/* ── Continue where you left off — violet accent ── */}
            {continueModule && (
              <motion.button
                type="button"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: 0.06 }}
                onClick={() => router.push(continueModule.href)}
                className="flex w-full cursor-pointer items-center gap-3 rounded-2xl border bg-card/90 px-4 py-[14px] text-left shadow-none backdrop-blur-sm transition-colors hover:bg-muted/30"
                style={{ borderColor: V.border }}
              >
                {/* violet icon */}
                <div style={{
                  width: '40px', height: '40px', borderRadius: '10px',
                  background: V.bg, border: `1px solid ${V.border}`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: V.color, flexShrink: 0,
                }}>
                  <BookOpen className="h-5 w-5" strokeWidth={2} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  {/* violet kicker */}
                  <p style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: V.color, marginBottom: '4px' }}>
                    Continue where you left off
                  </p>
                  <p style={{ fontSize: '15px', fontWeight: 600, color: '#f1f5f9', marginBottom: '6px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {continueModule.title}
                  </p>
                  <p style={{ fontSize: '12px', color: '#64748b', marginBottom: '8px' }}>
                    {continueModule.status === 'in_progress'
                      ? `In progress · ${continueModule.pct}% complete`
                      : 'Next up'}
                  </p>
                  {/* violet progress bar */}
                  <div style={{ height: '3px', background: 'rgba(255,255,255,0.08)', borderRadius: '2px', overflow: 'hidden' }}>
                    <div style={{
                      height: '100%', width: `${continueModule.pct}%`, borderRadius: '2px',
                      background: `linear-gradient(90deg, ${V.bg}, ${V.strong})`,
                    }} />
                  </div>
                </div>
                <ArrowRight className="h-5 w-5 shrink-0" style={{ color: V.color }} />
              </motion.button>
            )}

            {/* ── 4-card grid: Daily challenge / Habits / Score trend / Leaderboard ── */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.1 }}
              className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start"
            >
              {/* ── Daily challenge ── */}
              <PCard>
                <div style={S.cardHead}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                    <div style={S.sectionIcon}><CalendarDays className="h-3.5 w-3.5" strokeWidth={2.2} /></div>
                    <div>
                      <p style={S.eyebrow}>Today</p>
                      <p style={S.sectionTitle}>Daily challenge</p>
                    </div>
                  </div>
                </div>
                <div style={{ ...S.cardBody, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {dailyChallengePending ? (
                    <Skeleton className="h-24 w-full rounded-xl" />
                  ) : dailyChallenge?.completed ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', textAlign: 'center', padding: '4px 0' }}>
                      <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: 'rgba(34,197,94,0.2)', border: '2px solid rgba(34,197,94,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Check className="h-6 w-6 text-green-500" strokeWidth={2.75} />
                      </div>
                      <p style={{ fontSize: '15px', fontWeight: 600, color: '#e2e8f0', margin: 0 }}>Challenge complete!</p>
                      <p style={{ fontSize: '13px', color: '#64748b', margin: 0 }}>+{(dailyChallenge?.xp_reward ?? 0).toLocaleString()} XP earned today</p>
                      <span style={{ display: 'inline-flex', alignItems: 'center', fontSize: '11px', fontWeight: 700, padding: '4px 10px', borderRadius: '999px', background: 'rgba(34,197,94,0.15)', color: '#22c55e', border: '1px solid rgba(34,197,94,0.35)' }}>Done</span>
                    </div>
                  ) : (
                    (() => {
                      const dc = dailyChallenge;
                      const xp = dc?.xp_reward ?? 0;
                      const hoursLeft = hoursLeftToday();
                      const amber = hoursLeft < 6;
                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          {dc?.title && <p style={{ fontSize: '15px', fontWeight: 600, color: '#f1f5f9', margin: 0, lineHeight: 1.35 }}>{dc.title}</p>}
                          {dc?.description && <p style={{ fontSize: '12px', color: '#64748b', margin: 0, lineHeight: 1.5 }}>{dc.description}</p>}
                          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', fontSize: '12px', fontWeight: 700, padding: '6px 12px', borderRadius: '999px', background: 'hsl(var(--primary) / 0.12)', color: 'hsl(var(--primary))', border: '1px solid hsl(var(--primary) / 0.35)' }}>
                              {xp} XP
                            </span>
                            <span style={{ fontSize: '12px', color: amber ? '#f59e0b' : 'rgba(148,163,184,0.75)' }}>
                              {hoursLeft}h left today
                            </span>
                          </div>
                          <Button type="button" className="h-11 w-full rounded-xl font-semibold shadow-none" onClick={() => router.push('/daily-challenge')}>
                            Take the challenge →
                          </Button>
                        </div>
                      );
                    })()
                  )}
                </div>
              </PCard>

              {/* ── Habits — active dots use primary blue ── */}
              <PCard>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', borderBottom: '1px solid rgba(255,255,255,0.06)', padding: '14px 20px', marginBottom: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                    <div style={S.sectionIcon}><Flame className="h-3.5 w-3.5" strokeWidth={2.2} /></div>
                    <div>
                      <p style={S.eyebrow}>Habits</p>
                      <p style={S.sectionTitle}>{streakWeekTitle}</p>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                    <button type="button" disabled={!canStreakWeekPrev} onClick={() => setStreakWeekOffset((o) => o + 1)} aria-label="Previous week" style={{ width: '28px', height: '28px', borderRadius: '50%', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.04)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: canStreakWeekPrev ? 'pointer' : 'default', opacity: canStreakWeekPrev ? 1 : 0.3, color: '#94a3b8' }}>
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" disabled={!canStreakWeekNext} onClick={() => setStreakWeekOffset((o) => Math.max(0, o - 1))} aria-label="Next week" style={{ width: '28px', height: '28px', borderRadius: '50%', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.04)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: canStreakWeekNext ? 'pointer' : 'default', opacity: canStreakWeekNext ? 1 : 0.3, color: '#94a3b8' }}>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div style={{ padding: '10px 20px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <p style={{ fontSize: '12px', color: '#64748b', lineHeight: 1.5 }}>{streakMessage}</p>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px' }}>
                    {streakWeek.map((day, i) => (
                      <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '10px', fontWeight: day.isActive ? 700 : 500, color: day.isActive ? 'hsl(var(--primary))' : '#334155', letterSpacing: '.05em' }}>{day.label}</span>
                        <div style={{
                          width: '28px', height: '28px', borderRadius: '50%',
                          background: day.isActive ? 'hsl(var(--primary))' : day.isToday ? 'transparent' : 'rgba(255,255,255,0.04)',
                          border: day.isActive ? '2px solid hsl(var(--primary) / 0.6)' : day.isToday ? '2px solid rgba(251,191,36,0.6)' : '1px solid rgba(255,255,255,0.08)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          opacity: day.isFuture && !day.isActive ? 0.35 : 1,
                          boxShadow: day.isActive ? '0 0 8px hsl(var(--primary) / 0.35)' : 'none',
                        }}>
                          {day.isActive
                            ? <Check className="h-3.5 w-3.5 text-white" strokeWidth={2.5} />
                            : day.isToday
                              ? <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#fbbf24', display: 'block' }} />
                              : <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: 'rgba(148,163,184,0.3)', display: 'block' }} />}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </PCard>

              {/* ── Score trend ── */}
              <PCard>
                <div style={S.cardHead}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                    <div style={S.sectionIcon}><LineChart className="h-3.5 w-3.5" strokeWidth={2.2} /></div>
                    <div>
                      <p style={S.eyebrow}>Progress</p>
                      <p style={S.sectionTitle}>Am I improving?</p>
                    </div>
                  </div>
                </div>
                <div style={{ ...S.cardBody, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {trendScores.length < 2 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '12px' }}>
                      <p style={{ fontSize: '13px', color: '#64748b', lineHeight: 1.55 }}>Complete 2+ scored sessions to see your improvement trend.</p>
                      <Button type="button" className="h-10 rounded-xl px-5 font-semibold shadow-none" onClick={() => router.push('/training')}>Start training →</Button>
                    </div>
                  ) : (() => {
                    const first = trendScores[0];
                    const latest = trendScores[trendScores.length - 1];
                    const delta = latest - first;
                    const avg = trendScores.reduce((a, b) => a + b, 0) / trendScores.length;
                    const barScores = trendScores.slice(-8);
                    const n = barScores.length;
                    const vbGap = 1.2;
                    const vbW = 100;
                    const barW = n > 0 ? (vbW - vbGap * (n - 1)) / n : 0;
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
                          {delta > 0 && (
                            <><span style={{ fontSize: '32px', fontWeight: 700, color: '#22c55e', fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>+{delta}%</span><TrendingUp className="h-7 w-7 shrink-0 text-green-500" strokeWidth={2.25} /><span style={{ fontSize: '13px', fontWeight: 600, color: '#22c55e' }}>Trending up</span></>
                          )}
                          {delta < 0 && (
                            <><span style={{ fontSize: '32px', fontWeight: 700, color: '#ef4444', fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{delta}%</span><TrendingDown className="h-7 w-7 shrink-0 text-red-500" strokeWidth={2.25} /><span style={{ fontSize: '13px', fontWeight: 600, color: '#ef4444' }}>Needs focus</span></>
                          )}
                          {delta === 0 && (
                            <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                              <span style={{ fontSize: '28px', fontWeight: 700, color: '#f59e0b' }}>Steady</span>
                              <span style={{ fontSize: '13px', fontWeight: 600, color: '#f59e0b' }}>Holding</span>
                            </div>
                          )}
                        </div>
                        <svg viewBox={`0 0 ${vbW} 60`} className="h-[48px] w-full" preserveAspectRatio="none" role="img" aria-label="Session scores">
                          {barScores.map((score, i) => {
                            const h = Math.max(2, (score / 100) * 58);
                            const x = i * (barW + vbGap);
                            const y = 60 - h;
                            return <rect key={i} x={x} y={y} width={barW} height={h} rx={1.2} fill={scoreTrendBarFill(score)} />;
                          })}
                        </svg>
                        <p style={{ fontSize: '12px', color: 'rgba(148,163,184,0.65)', margin: 0 }}>
                          Latest: {latest}% &nbsp;·&nbsp; Avg: {Math.round(avg)}%
                        </p>
                      </div>
                    );
                  })()}
                </div>
              </PCard>

              {/* ── Leaderboard — #3 rank uses violet ── */}
              <PCard>
                <div style={S.cardHead}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                    <div style={S.sectionIcon}><Trophy className="h-3.5 w-3.5" strokeWidth={2.2} /></div>
                    <div>
                      <p style={S.eyebrow}>Leaderboard</p>
                      <p style={S.sectionTitle}>Team standings</p>
                    </div>
                  </div>
                  <button type="button" style={S.cardLink} onClick={() => router.push('/leaderboard')}>View all →</button>
                </div>
                <div style={{ ...S.cardBody, paddingTop: '4px' }}>
                  {leaderboardTop.length === 0 ? (
                    <p style={{ fontSize: '13px', color: '#64748b', padding: '4px 0', textAlign: 'center' }}>No leaderboard data yet.</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', maxHeight: 'min(280px, 45vh)', overflowY: 'auto' }}>
                      {leaderboardTop.slice(0, 8).map((row) => {
                        const isMe = Boolean(currentUserId && row.user_id === currentUserId);
                        // rank color: #1 amber, #2 silver, #3 violet
                        const rankColor = row.rank === 1 ? '#fbbf24' : row.rank === 2 ? '#94a3b8' : row.rank === 3 ? V.color : '#64748b';
                        return (
                          <div
                            key={`${row.rank}-${row.user_id ?? row.name}`}
                            style={{
                              display: 'flex', alignItems: 'center', gap: '10px',
                              padding: '6px 10px', borderRadius: '10px',
                              background: isMe ? 'hsl(var(--primary) / 0.08)' : 'transparent',
                              border: isMe ? '1px solid hsl(var(--primary) / 0.2)' : '1px solid transparent',
                            }}
                          >
                            <span style={{ fontSize: '12px', fontWeight: 700, color: rankColor, width: '22px', fontVariantNumeric: 'tabular-nums' }}>{row.rank}</span>
                            <div style={{
                              width: '26px', height: '26px', borderRadius: '50%',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              fontSize: '9px', fontWeight: 700, flexShrink: 0,
                              background: isMe ? 'hsl(var(--primary))' : 'rgba(255,255,255,0.06)',
                              color: isMe ? '#fff' : '#94a3b8',
                              border: isMe ? 'none' : '1px solid rgba(255,255,255,0.08)',
                            }}>
                              {initialsFromName(row.name)}
                            </div>
                            <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
                              <p style={{ flex: '1 1 auto', minWidth: 0, fontSize: '13px', fontWeight: 600, color: '#e2e8f0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {row.name.split(/\s+/)[0]}
                              </p>
                              <span style={{ fontSize: '11px', color: '#475569', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{row.xp.toLocaleString()} XP</span>
                            </div>
                            {isMe && (
                              <span style={{ fontSize: '10px', fontWeight: 700, padding: '3px 8px', borderRadius: '999px', flexShrink: 0, background: 'hsl(var(--primary) / 0.15)', color: 'hsl(var(--primary))', border: '1px solid hsl(var(--primary) / 0.3)' }}>
                                YOU
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </PCard>
            </motion.div>

            {/* ── Skills full width — violet for mid-range bars (55-75%) ── */}
            {skillBars.length > 0 && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.12 }}>
                <PCard>
                  <div style={S.cardHead}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                      {/* violet icon for skills */}
                      <div style={S.sectionIconViolet}><BarChart3 className="h-3.5 w-3.5" strokeWidth={2.2} /></div>
                      <div><p style={S.eyebrow}>Skills</p><p style={S.sectionTitle}>Strengths &amp; gaps</p></div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '10px', color: 'rgba(148,163,184,0.45)' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><span style={{ width: '8px', height: '8px', borderRadius: '2px', background: '#22c55e', display: 'inline-block' }} />Strong</span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><span style={{ width: '8px', height: '8px', borderRadius: '2px', background: V.strong, display: 'inline-block' }} />Developing</span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><span style={{ width: '8px', height: '8px', borderRadius: '2px', background: '#ef4444', display: 'inline-block' }} />Focus</span>
                    </div>
                  </div>
                  <div style={{ ...S.cardBody }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 32px' }}>
                      {skillBars.map((s) => (
                        <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <span style={{ fontSize: '12px', color: '#64748b', width: '110px', flexShrink: 0 }}>{s.label}</span>
                          <div style={{ flex: 1, height: '5px', background: 'rgba(255,255,255,0.06)', borderRadius: '3px', overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: `${s.value}%`, borderRadius: '3px', background: skillBarFill(s.value) }} />
                          </div>
                          <span style={{ fontSize: '12px', fontWeight: 700, width: '32px', textAlign: 'right', flexShrink: 0, fontVariantNumeric: 'tabular-nums', color: skillValueColor(s.value) }}>
                            {s.value}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </PCard>
              </motion.div>
            )}

            {/* ── Sessions + Replay ── */}
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.14 }} className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <PCard>
                <div style={S.cardHead}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                    <div style={S.sectionIcon}><BarChart3 className="h-3.5 w-3.5" strokeWidth={2.2} /></div>
                    <div><p style={S.eyebrow}>Activity</p><p style={S.sectionTitle}>Last 5 reps</p></div>
                  </div>
                </div>
                <div style={{ padding: '0 16px 16px' }}>
                  {recentSessions.length > 0 ? recentSessions.map((s) => (
                    <button key={s.id} type="button" onClick={() => router.push(`/sessions/${s.id}`)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 0', borderBottom: '1px solid rgba(255,255,255,0.05)', background: 'none', borderWidth: 0, borderBottomWidth: '1px', borderBottomStyle: 'solid', borderBottomColor: 'rgba(255,255,255,0.05)', cursor: 'pointer', textAlign: 'left' }}>
                      <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: scoreBg(s.score), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', fontWeight: 700, color: scoreColor(s.score), flexShrink: 0 }}>
                        {s.score != null ? s.score : '—'}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ fontSize: '13px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#e2e8f0' }}>{s.name}</p>
                        <p style={{ fontSize: '11px', color: '#475569', marginTop: '1px' }}>{s.company} · {new Date(s.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</p>
                      </div>
                      <span style={{ fontSize: '13px', fontWeight: 700, color: scoreColor(s.score), flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>{s.score != null ? `${s.score}%` : '—'}</span>
                    </button>
                  )) : (
                    <p style={{ fontSize: '13px', color: '#475569', padding: '20px 0', textAlign: 'center' }}>No sessions yet. Start a scored rep from training.</p>
                  )}
                </div>
              </PCard>

              <PCard>
                <div style={S.cardHead}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                    <div style={S.sectionIcon}><Video className="h-3.5 w-3.5" strokeWidth={2.2} /></div>
                    <div><p style={S.eyebrow}>Replay</p><p style={S.sectionTitle}>Last session · moments</p></div>
                  </div>
                  {latestSession && <button type="button" style={S.cardLink} onClick={() => router.push(`/sessions/${latestSession.id}`)}>Full review →</button>}
                </div>
                <div style={S.cardBody}>
                  {latestSession ? (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '10px', marginBottom: '12px', cursor: 'pointer' }} onClick={() => router.push(`/sessions/${latestSession.id}`)}>
                        <div style={{ width: '34px', height: '34px', borderRadius: '8px', background: 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <Play className="h-3.5 w-3.5 text-muted-foreground" />
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p style={{ fontSize: '13px', fontWeight: 600, color: '#e2e8f0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{latestSession.name}</p>
                          <p style={{ fontSize: '11px', color: '#475569', marginTop: '1px' }}>{latestSession.company} · {new Date(latestSession.date).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}{latestSession.score != null ? ` · ${latestSession.score}%` : ''}</p>
                        </div>
                        {latestSession.score != null && <span style={{ fontSize: '18px', fontWeight: 700, color: scoreColor(latestSession.score), flexShrink: 0 }}>{latestSession.score}%</span>}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {replayMoments.map((m) => (
                          <div key={m.t + m.label} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '8px 10px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '8px' }}>
                            <span style={{ fontSize: '10px', fontWeight: 600, color: '#334155', fontVariantNumeric: 'tabular-nums', width: '44px', flexShrink: 0, paddingTop: '1px', fontFamily: 'monospace' }}>{m.t}</span>
                            <span style={{ fontSize: '12px', color: '#94a3b8', lineHeight: 1.45, flex: 1 }}>{m.label}</span>
                            {/* neutral tag → violet */}
                            <span style={{
                              fontSize: '9px', fontWeight: 700, padding: '1px 6px', borderRadius: '5px', flexShrink: 0,
                              background: m.kind === 'ok' ? 'rgba(34,197,94,0.15)' : m.kind === 'warn' ? 'rgba(245,158,11,0.15)' : V.bg,
                              color: m.kind === 'ok' ? '#22c55e' : m.kind === 'warn' ? '#fbbf24' : V.color,
                            }}>
                              {m.kind === 'ok' ? 'Good' : m.kind === 'warn' ? 'Review' : 'Neutral'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p style={{ fontSize: '13px', color: '#475569', padding: '20px 0', textAlign: 'center' }}>No sessions yet. Start a scored rep from training.</p>
                  )}
                </div>
              </PCard>
            </motion.div>

            {/* ── Continuity fallback ── */}
            {!continueModule && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.14 }}>
                <PCard>
                  <div style={S.cardHead}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                      <div style={S.sectionIconViolet}><BookOpen className="h-3.5 w-3.5" strokeWidth={2.2} /></div>
                      <div><p style={S.eyebrow}>Continuity</p><p style={S.sectionTitle}>Learning path</p></div>
                    </div>
                  </div>
                  <div style={S.cardBody}>
                    {learnProgressLoading ? (
                      <Skeleton className="h-20 w-full rounded-xl" />
                    ) : (
                      <p style={{ fontSize: '13px', color: '#475569', lineHeight: 1.55 }}>
                        When your org assigns a program, modules will appear in Continue where you left off.
                      </p>
                    )}
                  </div>
                </PCard>
              </motion.div>
            )}

            {/* ── Assignments — upcoming uses violet ── */}
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.16 }}>
              <PCard>
                <div style={{ ...S.cardHead, borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: '14px', marginBottom: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                    <div style={S.sectionIcon}><ListChecks className="h-3.5 w-3.5" strokeWidth={2.2} /></div>
                    <div>
                      <p style={S.eyebrow}>Assignments</p>
                      <p style={S.sectionTitle}>On your list</p>
                      <p style={{ fontSize: '12px', color: '#475569', marginTop: '4px' }}>Required work first — stay aligned with your program.</p>
                    </div>
                  </div>
                </div>
                {learnProgressLoading ? (
                  <div style={{ padding: '16px 20px' }}><Skeleton className="h-24 w-full" /></div>
                ) : assignmentRows.length > 0 ? (
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                    {assignmentRows.map((a) => (
                      <li key={a.id}>
                        <button
                          type="button"
                          onClick={() => router.push(a.href)}
                          style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 20px', background: 'none', border: 'none', borderBottom: '1px solid rgba(255,255,255,0.05)', cursor: 'pointer', textAlign: 'left', transition: 'background .15s' }}
                          onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.02)')}
                          onMouseLeave={(e) => (e.currentTarget.style.background = 'none')}
                        >
                          {/* upcoming → violet bar */}
                          <div style={{ width: '4px', height: '36px', borderRadius: '999px', flexShrink: 0, background: a.urgency === 'high' ? '#ef4444' : a.urgency === 'med' ? '#f59e0b' : V.strong }} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <p style={{ fontSize: '13px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#e2e8f0' }}>{a.title}</p>
                            <p style={{ fontSize: '11px', color: '#475569', marginTop: '2px' }}>{a.isRequired ? 'Required' : 'Recommended'}{a.inProg ? ' · in progress' : ' · not started'}</p>
                          </div>
                          {/* upcoming → violet tag */}
                          <span style={{
                            fontSize: '10px', fontWeight: 700, padding: '3px 8px', borderRadius: '6px', flexShrink: 0,
                            background: a.urgency === 'high' ? 'rgba(239,68,68,0.15)' : a.urgency === 'med' ? 'rgba(245,158,11,0.15)' : V.bg,
                            color: a.urgency === 'high' ? '#ef4444' : a.urgency === 'med' ? '#f59e0b' : V.color,
                          }}>
                            {a.urgency === 'high' ? 'Priority' : a.urgency === 'med' ? 'Due soon' : 'Upcoming'}
                          </span>
                          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/40" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div style={{ padding: '16px 20px' }}>
                    <p style={{ fontSize: '13px', color: '#475569', textAlign: 'center', padding: '8px 0' }}>No open assignments. Your manager can publish a track any time.</p>
                  </div>
                )}
              </PCard>
            </motion.div>

          </div>
        )}

        {/* ── Footer ── */}
        <p style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: 'rgba(148,163,184,0.35)', marginTop: '32px' }}>
          <Clock className="h-3 w-3 opacity-80" />
          Data refreshes as you complete sessions; assignments follow your org&apos;s program.
        </p>
      </div>
    </div>
  );
}