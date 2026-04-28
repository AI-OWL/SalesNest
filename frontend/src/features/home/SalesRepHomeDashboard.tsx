'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crosshair,
  Flame,
  ListChecks,
  Play,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Trophy,
  Zap,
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
  if (score == null) return 'var(--color-text-tertiary, var(--sn-text-3))';
  if (score >= 80) return '#639922';
  if (score >= 65) return 'hsl(var(--primary))';
  return '#E24B4A';
}
function scoreBg(score: number | null | undefined): string {
  if (score == null) return 'hsl(var(--muted))';
  if (score >= 80) return '#EAF3DE';
  if (score >= 65) return 'hsl(var(--primary) / 0.1)';
  return '#FCEBEB';
}
function scoreTrendBarFill(score: number): string {
  if (score >= 80) return '#639922';
  if (score >= 65) return 'hsl(var(--primary))';
  return '#E24B4A';
}
function hoursLeftToday(): number {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  return Math.max(0, Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60)));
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

/* ─── layout tokens (inline design system) ─ */
const C = {
  /** Owner/manager home: `bg-card/90` */
  cardSurface: 'hsl(var(--card) / 0.9)',
  /** Nested rows / chips: `bg-muted` */
  mutedSurface: 'hsl(var(--muted))',
  borderTertiary: 'var(--color-border-tertiary, var(--sn-border-subtle))',
  textPrimary: 'var(--color-text-primary, var(--sn-text-1))',
  textSecondary: 'var(--color-text-secondary, var(--sn-text-2))',
  textMuted: 'var(--color-text-tertiary, var(--sn-text-3))',
  primaryCtaShadow: '0 2px 10px hsl(var(--primary) / 0.25)',
} as const;

const S = {
  cardBase: {
    background: C.cardSurface,
    border: `0.5px solid ${C.borderTertiary}`,
    borderRadius: '14px',
    overflow: 'hidden',
  } as React.CSSProperties,
  statCard: {
    background: C.cardSurface,
    border: `0.5px solid ${C.borderTertiary}`,
    borderRadius: '12px',
    padding: '14px',
  } as React.CSSProperties,
  cardHead: {
    padding: '14px 20px 0',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: '10px',
  } as React.CSSProperties,
  cardHeadDivider: {
    padding: '14px 20px',
    marginBottom: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottom: `0.5px solid ${C.borderTertiary}`,
  } as React.CSSProperties,
  cardBody: {
    padding: '0 20px 16px',
  } as React.CSSProperties,
  eyebrow: {
    fontSize: '10px',
    fontWeight: 500,
    letterSpacing: '.12em',
    textTransform: 'uppercase' as const,
    color: C.textSecondary,
    marginBottom: '4px',
  } as React.CSSProperties,
  sectionTitle: {
    fontSize: '17px',
    fontWeight: 500,
    color: C.textPrimary,
    lineHeight: 1.3,
  } as React.CSSProperties,
  cardLink: {
    fontSize: '11px',
    fontWeight: 500,
    color: C.textMuted,
    cursor: 'pointer',
    background: 'none',
    border: 'none',
    padding: 0,
  } as React.CSSProperties,
  pill: (variant: 'streak-ok' | 'streak-bad' | 'xp' | 'rank') => {
    const map = {
      'streak-ok': { bg: '#FAEEDA', color: '#633806', border: '#FAC775' },
      'streak-bad': { bg: '#FCEBEB', color: '#E24B4A', border: '#E24B4A' },
      'xp': { bg: 'hsl(var(--primary) / 0.12)', color: 'hsl(var(--primary))', border: 'hsl(var(--primary) / 0.35)' },
      'rank': { bg: C.mutedSurface, color: C.textMuted, border: C.borderTertiary },
    };
    const c = map[variant];
    return {
      display: 'inline-flex',
      alignItems: 'center',
      gap: '5px',
      fontSize: '12px',
      fontWeight: 500,
      padding: '6px 12px',
      borderRadius: '20px',
      border: `0.5px solid ${c.border}`,
      background: c.bg,
      color: c.color,
    } as React.CSSProperties;
  },
  primaryBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '6px',
    background: 'hsl(var(--primary))',
    color: '#fff',
    border: 'none',
    borderRadius: '8px',
    padding: '9px 18px',
    fontSize: '13px',
    fontWeight: 500,
    cursor: 'pointer',
    boxShadow: C.primaryCtaShadow,
  } as React.CSSProperties,
  primaryBtnFull: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    textAlign: 'center' as const,
    background: 'hsl(var(--primary))',
    color: '#fff',
    border: 'none',
    borderRadius: '8px',
    padding: '10px',
    fontSize: '13px',
    fontWeight: 500,
    cursor: 'pointer',
    boxShadow: C.primaryCtaShadow,
  } as React.CSSProperties,
  ghostBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '6px',
    background: 'transparent',
    border: `0.5px solid var(--color-border-secondary, var(--sn-border-md))`,
    borderRadius: '8px',
    padding: '9px 18px',
    fontSize: '13px',
    fontWeight: 500,
    cursor: 'pointer',
    color: C.textPrimary,
  } as React.CSSProperties,
};

function PCard({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <div style={{ ...S.cardBase, ...style }}>{children}</div>;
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
      <div
        style={{
          position: 'relative',
          marginLeft: 'auto',
          marginRight: 'auto',
          width: '100%',
          maxWidth: 'min(100%, 90rem)',
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          boxSizing: 'border-box',
          paddingLeft: layout === 'home' ? 'clamp(16px, 4vw, 32px)' : '16px',
          paddingRight: layout === 'home' ? 'clamp(16px, 4vw, 32px)' : '24px',
          paddingBottom: layout === 'home' ? '56px' : '32px',
          paddingTop: layout === 'home' ? '28px' : '16px',
        }}
      >
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: '16px',
            paddingBottom: '20px',
            marginBottom: 0,
            borderBottom: `0.5px solid ${C.borderTertiary}`,
          }}
        >
          <div style={{ minWidth: 0, flex: '1 1 280px' }}>
            <h1 style={{ fontSize: '22px', fontWeight: 500, color: C.textPrimary, margin: '0 0 8px', lineHeight: 1.25 }}>
              Hey, {firstName}
            </h1>
            {(organizationLine || (profile && typeof (profile as Record<string, unknown>).job_title === 'string')) ? (
              <p style={{ fontSize: '13px', fontWeight: 500, color: C.textMuted, margin: 0, lineHeight: 1.45 }}>
                {organizationLine ?? ''}
                {organizationLine && typeof (profile as Record<string, unknown>).job_title === 'string' ? ' · ' : ''}
                {typeof (profile as Record<string, unknown>).job_title === 'string' ? String((profile as Record<string, unknown>).job_title) : ''}
              </p>
            ) : null}
          </div>
          {mainReady ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
              <div style={S.pill(streakAtRisk ? 'streak-bad' : 'streak-ok')}>
                <Flame style={{ width: 14, height: 14, flexShrink: 0 }} />
                {streakAtRisk ? 'Streak at risk' : `${streak}d streak`}
              </div>
              <div style={S.pill('xp')}>
                <Zap style={{ width: 14, height: 14, flexShrink: 0 }} />
                {totalXP.toLocaleString()} XP
              </div>
              {rank > 0 && (
                <div style={S.pill('rank')}>
                  <Trophy style={{ width: 14, height: 14, flexShrink: 0 }} />
                  #{rank}
                </div>
              )}
            </div>
          ) : <Skeleton style={{ height: 40, width: 224, borderRadius: 999 }} />}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.04 }}
          style={{ marginTop: '20px', width: '100%', minWidth: 0 }}
        >
          <div style={{ ...S.statCard, padding: '14px 16px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: '8px', marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', fontWeight: 500, color: C.textPrimary }}>
                {levelTierName ? `Level ${level} — ${levelTierName}` : `Level ${level}`}
              </span>
              <span style={{ fontSize: '12px', fontWeight: 500, fontVariantNumeric: 'tabular-nums', color: C.textSecondary }}>
                {currentXP.toLocaleString()} / {xpToNext.toLocaleString()} XP to next
              </span>
            </div>
            <ProgressBar value={xpPercent} height={4} color="hsl(var(--primary))" squareTrack />
          </div>
        </motion.div>

        {!mainReady && (
          <div style={{ marginTop: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <Skeleton style={{ height: 128, width: '100%', borderRadius: 14 }} />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '14px' }}>
              {[...Array(4)].map((_, i) => <Skeleton key={i} style={{ height: 88, borderRadius: 12 }} />)}
            </div>
            <Skeleton style={{ height: 192, width: '100%', borderRadius: 14 }} />
          </div>
        )}

        {mainReady && (
          <div style={{ marginTop: '32px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.06 }}>
              <div style={{ position: 'relative', ...S.cardBase, padding: '18px 20px', border: '0.5px solid hsl(var(--primary) / 0.35)' }}>
                {dailyChallenge && !dailyChallenge.completed && (dailyChallenge.xp_reward ?? 0) > 0 ? (
                  <div
                    style={{
                      position: 'absolute',
                      top: 16,
                      right: 16,
                      fontSize: '11px',
                      fontWeight: 500,
                      padding: '4px 10px',
                      borderRadius: '20px',
                      border: '0.5px solid #FAC775',
                      background: '#FAEEDA',
                      color: '#633806',
                    }}
                  >
                    {dailyChallenge.xp_reward} XP available
                  </div>
                ) : null}
                <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: '10px',
                      flexShrink: 0,
                      background: 'hsl(var(--primary) / 0.1)',
                      border: '0.5px solid hsl(var(--primary) / 0.25)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Sparkles style={{ width: 18, height: 18, color: 'hsl(var(--primary))' }} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: '10px', fontWeight: 500, letterSpacing: '.12em', textTransform: 'uppercase', color: 'hsl(var(--primary))', margin: '0 0 5px' }}>
                      AI · your focus right now
                    </p>
                    <p style={{ fontSize: '17px', fontWeight: 500, color: C.textPrimary, lineHeight: 1.35, margin: '0 0 4px' }}>{aiDirectiveTitle}</p>
                    <p style={{ fontSize: '13px', fontWeight: 500, color: C.textSecondary, lineHeight: 1.5, margin: '0 0 14px', maxWidth: 520 }}>{coachingBrief.subhead}</p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {nudgeEffective ? (
                        <Link href={nudgeEffective.action_href} style={{ ...S.primaryBtn, textDecoration: 'none' }}>
                          {nudgeEffective.action_label}
                        </Link>
                      ) : null}
                      <button type="button" style={S.primaryBtn} onClick={() => router.push('/training')}>
                        <Play style={{ width: 14, height: 14 }} />
                        Start training
                      </button>
                      <button type="button" style={S.ghostBtn} onClick={() => router.push('/daily-challenge')}>
                        Daily challenge
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>

            {continueModule ? (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.08 }}>
                <button
                  type="button"
                  onClick={() => router.push(continueModule.href)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    cursor: 'pointer',
                    textAlign: 'left',
                    background: C.cardSurface,
                    border: `0.5px solid ${C.borderTertiary}`,
                    borderRadius: '14px',
                    padding: '14px 16px',
                  }}
                >
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: '9px',
                      flexShrink: 0,
                      background: '#EEEDFE',
                      border: '0.5px solid #AFA9EC',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#7F77DD',
                    }}
                  >
                    <BookOpen style={{ width: 18, height: 18 }} strokeWidth={2} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: '10px', fontWeight: 500, letterSpacing: '.1em', textTransform: 'uppercase', color: '#7F77DD', margin: '0 0 2px' }}>Continue where you left off</p>
                    <p style={{ fontSize: '13px', fontWeight: 500, color: C.textPrimary, margin: '0 0 6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{continueModule.title}</p>
                    <div style={{ height: 3, background: C.borderTertiary, borderRadius: 2, overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${continueModule.pct}%`, background: '#7F77DD', borderRadius: 2 }} />
                    </div>
                    <p style={{ fontSize: '11px', fontWeight: 500, color: C.textSecondary, margin: '4px 0 0' }}>
                      {continueModule.status === 'in_progress' ? `In progress · ${continueModule.pct}%` : 'Next up'}
                    </p>
                  </div>
                  <ChevronRight style={{ width: 20, height: 20, flexShrink: 0, color: C.textMuted }} />
                </button>
              </motion.div>
            ) : null}

            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.1 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '10px' }}>
                {([
                  { label: 'Total XP', value: totalXP.toLocaleString(), Icon: Zap, iconBg: 'hsl(var(--primary) / 0.1)', iconColor: 'hsl(var(--primary))' },
                  {
                    label: 'Avg score',
                    value: skillAverage > 0 ? `${skillAverage}%` : avgScore > 0 ? `${Math.round(avgScore)}%` : '—',
                    Icon: Crosshair,
                    iconBg: '#EAF3DE',
                    iconColor: '#3B6D11',
                  },
                  { label: 'Sessions', value: String(totalSessions), Icon: BarChart3, iconBg: '#EEEDFE', iconColor: '#534AB7' },
                  { label: 'Team rank', value: rank > 0 ? `#${rank}` : '—', Icon: Trophy, iconBg: '#FAEEDA', iconColor: '#854F0B' },
                ] as const).map(({ label, value, Icon, iconBg, iconColor }) => (
                  <div key={label} style={S.statCard}>
                    <div style={{ width: 24, height: 24, borderRadius: 6, marginBottom: 8, background: iconBg, display: 'flex', alignItems: 'center', justifyContent: 'center', color: iconColor }}>
                      <Icon style={{ width: 12, height: 12 }} strokeWidth={1.75} />
                    </div>
                    <div style={{ fontSize: '10px', fontWeight: 500, letterSpacing: '.08em', textTransform: 'uppercase', color: C.textSecondary, marginBottom: 4 }}>{label}</div>
                    <div style={{ fontSize: '20px', fontWeight: 500, color: C.textPrimary, fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{value}</div>
                  </div>
                ))}
              </div>
            </motion.div>

            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.12 }} style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '14px' }}>
              <PCard>
                <div style={{ padding: '14px 20px 0' }}>
                  <p style={{ ...S.eyebrow, letterSpacing: '.12em' }}>Progress</p>
                  <p style={S.sectionTitle}>Am I improving?</p>
                </div>
                <div style={{ ...S.cardBody, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {trendScores.length < 2 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '12px' }}>
                      <p style={{ fontSize: '13px', fontWeight: 500, color: C.textSecondary, lineHeight: 1.55, margin: 0 }}>
                        Complete 2+ scored sessions to see your improvement trend.
                      </p>
                      <button type="button" style={S.primaryBtn} onClick={() => router.push('/training')}>
                        Start training →
                      </button>
                    </div>
                  ) : (() => {
                    const first = trendScores[0];
                    const latest = trendScores[trendScores.length - 1];
                    const delta = latest - first;
                    const avg = trendScores.reduce((a, b) => a + b, 0) / trendScores.length;
                    const barScores = trendScores.slice(-8);
                    const better = delta > 0;
                    const worse = delta < 0;
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
                          {better ? (
                            <>
                              <span style={{ fontSize: '26px', fontWeight: 500, color: '#639922', fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>+{delta}%</span>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 10px', borderRadius: '999px', background: '#EAF3DE', color: '#639922', fontSize: '12px', fontWeight: 500 }}>
                                <TrendingUp style={{ width: 14, height: 14 }} />
                                Trending up
                              </span>
                            </>
                          ) : null}
                          {worse ? (
                            <>
                              <span style={{ fontSize: '26px', fontWeight: 500, color: '#E24B4A', fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{delta}%</span>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 10px', borderRadius: '999px', background: '#FCEBEB', color: '#E24B4A', fontSize: '12px', fontWeight: 500 }}>
                                <TrendingDown style={{ width: 14, height: 14 }} />
                                Needs focus
                              </span>
                            </>
                          ) : null}
                          {!better && !worse ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: '999px', background: '#FAEEDA', color: '#BA7517', fontSize: '14px', fontWeight: 500 }}>
                              Steady · Holding
                            </span>
                          ) : null}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'flex-end', gap: '4px', height: '48px' }}>
                          {barScores.map((score, i) => (
                            <div
                              key={i}
                              style={{
                                flex: 1,
                                height: `${Math.max(4, Math.round((score / 100) * 44))}px`,
                                borderRadius: '3px 3px 0 0',
                                background: scoreTrendBarFill(score),
                                minHeight: 4,
                              }}
                            />
                          ))}
                        </div>
                        <p style={{ fontSize: '11px', fontWeight: 500, color: C.textSecondary, margin: '6px 0 0' }}>
                          Latest: {latest}% · Avg: {Math.round(avg)}%
                        </p>
                      </div>
                    );
                  })()}
                </div>
              </PCard>

              <PCard>
                <div style={{ padding: '14px 20px 0' }}>
                  <p style={S.eyebrow}>Today</p>
                  <p style={S.sectionTitle}>Daily challenge</p>
                </div>
                <div style={{ ...S.cardBody, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {dailyChallengePending ? (
                    <Skeleton style={{ height: 80, width: '100%', borderRadius: 12 }} />
                  ) : dailyChallenge?.completed ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', textAlign: 'center', padding: '4px 0' }}>
                      <div
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: '50%',
                          background: '#EAF3DE',
                          border: '0.5px solid #639922',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Check style={{ width: 22, height: 22, color: '#639922' }} strokeWidth={2.5} />
                      </div>
                      <p style={{ fontSize: '14px', fontWeight: 500, color: C.textPrimary, margin: 0 }}>Challenge complete!</p>
                      <p style={{ fontSize: '12px', fontWeight: 500, color: '#639922', margin: 0 }}>
                        +{(dailyChallenge?.xp_reward ?? 0).toLocaleString()} XP earned
                      </p>
                    </div>
                  ) : (
                    (() => {
                      const dc = dailyChallenge;
                      const xp = dc?.xp_reward ?? 0;
                      const hoursLeft = hoursLeftToday();
                      const amber = hoursLeft < 6;
                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          {dc?.title ? (
                            <p style={{ fontSize: '15px', fontWeight: 500, color: C.textPrimary, margin: 0, lineHeight: 1.35 }}>{dc.title}</p>
                          ) : null}
                          {dc?.description ? (
                            <p style={{ fontSize: '12px', fontWeight: 500, color: C.textSecondary, margin: 0, lineHeight: 1.5 }}>{dc.description}</p>
                          ) : null}
                          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                fontSize: '12px',
                                fontWeight: 500,
                                padding: '6px 12px',
                                borderRadius: '999px',
                                background: '#FAEEDA',
                                color: '#633806',
                                border: '0.5px solid #FAC775',
                              }}
                            >
                              {xp} XP
                            </span>
                            <span style={{ fontSize: '12px', fontWeight: 500, color: amber ? '#EF9F27' : C.textMuted }}>
                              {hoursLeft}h left today
                            </span>
                          </div>
                          <button type="button" style={S.primaryBtnFull} onClick={() => router.push('/daily-challenge')}>
                            Take the challenge →
                          </button>
                        </div>
                      );
                    })()
                  )}
                </div>
              </PCard>
            </motion.div>

            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.14 }} style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '14px', alignItems: 'stretch' }}>
              <PCard style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                <div style={{ ...S.cardHead, borderBottom: `0.5px solid ${C.borderTertiary}`, paddingBottom: '12px', marginBottom: 0 }}>
                  <div>
                    <p style={S.eyebrow}>Leaderboard</p>
                    <p style={S.sectionTitle}>Team standings</p>
                  </div>
                  <button type="button" style={S.cardLink} onClick={() => router.push('/leaderboard')}>View all →</button>
                </div>
                <div style={{ ...S.cardBody, flex: 1, paddingTop: '8px' }}>
                  {leaderboardTop.length === 0 ? (
                    <p style={{ fontSize: '13px', fontWeight: 500, color: C.textSecondary, padding: '8px 0', textAlign: 'center', margin: 0 }}>No leaderboard data yet.</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      {leaderboardTop.slice(0, 8).map((row, idx, arr) => {
                        const isMe = Boolean(currentUserId && row.user_id === currentUserId);
                        const last = idx === arr.length - 1;
                        return (
                          <div
                            key={`${row.rank}-${row.user_id ?? row.name}`}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px',
                              padding: isMe ? '7px 8px' : '7px 0',
                              margin: isMe ? '2px -4px' : undefined,
                              borderRadius: isMe ? '8px' : undefined,
                              background: isMe ? 'hsl(var(--primary) / 0.06)' : undefined,
                              border: isMe ? '0.5px solid hsl(var(--primary) / 0.2)' : undefined,
                              borderBottom: !last && !isMe ? `0.5px solid ${C.borderTertiary}` : undefined,
                            }}
                          >
                            <span style={{ width: '20px', fontSize: '11px', fontWeight: 500, fontVariantNumeric: 'tabular-nums', color: row.rank === 1 ? '#BA7517' : C.textMuted }}>
                              {row.rank}
                            </span>
                            <div
                              style={{
                                width: '26px',
                                height: '26px',
                                borderRadius: '50%',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '9px',
                                fontWeight: 500,
                                flexShrink: 0,
                                background: isMe ? 'hsl(var(--primary) / 0.12)' : C.mutedSurface,
                                color: isMe ? 'hsl(var(--primary))' : C.textSecondary,
                                border: isMe ? '0.5px solid hsl(var(--primary) / 0.3)' : `0.5px solid ${C.borderTertiary}`,
                              }}
                            >
                              {initialsFromName(row.name)}
                            </div>
                            <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: '5px' }}>
                              <span style={{ fontSize: '13px', fontWeight: 500, color: C.textPrimary, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {row.name}
                              </span>
                              {isMe ? (
                                <span style={{ fontSize: '9px', fontWeight: 500, padding: '2px 6px', borderRadius: '20px', background: 'hsl(var(--primary) / 0.1)', color: 'hsl(var(--primary))', border: '0.5px solid hsl(var(--primary) / 0.3)', flexShrink: 0 }}>
                                  YOU
                                </span>
                              ) : null}
                            </div>
                            <span style={{ fontSize: '11px', fontWeight: isMe ? 500 : 500, fontVariantNumeric: 'tabular-nums', color: isMe ? 'hsl(var(--primary))' : C.textSecondary }}>
                              {row.xp.toLocaleString()} XP
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </PCard>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', minWidth: 0 }}>
                <PCard>
                  <div style={S.cardHeadDivider}>
                    <div>
                      <p style={S.eyebrow}>Habits</p>
                      <p style={S.sectionTitle}>{streakWeekTitle}</p>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                      <button type="button" disabled={!canStreakWeekPrev} onClick={() => setStreakWeekOffset((o) => o + 1)} aria-label="Previous week" style={{ width: '28px', height: '28px', borderRadius: '50%', border: `0.5px solid ${C.borderTertiary}`, background: C.mutedSurface, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: canStreakWeekPrev ? 'pointer' : 'default', opacity: canStreakWeekPrev ? 1 : 0.3, color: C.textMuted }}>
                        <ChevronLeft style={{ width: 14, height: 14 }} />
                      </button>
                      <button type="button" disabled={!canStreakWeekNext} onClick={() => setStreakWeekOffset((o) => Math.max(0, o - 1))} aria-label="Next week" style={{ width: '28px', height: '28px', borderRadius: '50%', border: `0.5px solid ${C.borderTertiary}`, background: C.mutedSurface, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: canStreakWeekNext ? 'pointer' : 'default', opacity: canStreakWeekNext ? 1 : 0.3, color: C.textMuted }}>
                        <ChevronRight style={{ width: 14, height: 14 }} />
                      </button>
                    </div>
                  </div>
                  <div style={{ padding: '10px 20px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px' }}>
                      {streakWeek.map((day, i) => (
                        <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px' }}>
                          <span style={{ fontSize: '9px', fontWeight: 500, color: day.isActive ? 'hsl(var(--primary))' : C.textMuted }}>{day.label}</span>
                          <div
                            style={{
                              width: '28px',
                              height: '28px',
                              borderRadius: '50%',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              background: day.isActive ? 'hsl(var(--primary))' : day.isFuture ? 'transparent' : C.mutedSurface,
                              border: day.isActive
                                ? '0.5px solid hsl(var(--primary) / 0.6)'
                                : day.isToday && !day.isActive
                                  ? '0.5px solid #EF9F27'
                                  : `0.5px solid ${C.borderTertiary}`,
                              opacity: day.isFuture && !day.isActive ? 0.25 : 1,
                            }}
                          >
                            {day.isActive ? (
                              <Check style={{ width: 12, height: 12, color: '#fff' }} strokeWidth={2.5} />
                            ) : day.isToday ? (
                              <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#EF9F27', display: 'block' }} />
                            ) : (
                              <span style={{ width: day.isFuture ? 5 : 5, height: day.isFuture ? 5 : 5, borderRadius: '50%', background: day.isFuture ? 'rgba(80,80,88,0.3)' : 'rgba(80,80,88,0.35)', display: 'block' }} />
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                    <p style={{ fontSize: '12px', fontWeight: 500, color: C.textSecondary, lineHeight: 1.5, margin: 0 }}>{streakMessage}</p>
                  </div>
                </PCard>

                <PCard>
                  <div style={{ padding: '14px 20px 8px' }}>
                    <p style={S.eyebrow}>Assignments</p>
                    <p style={S.sectionTitle}>On your list</p>
                    <p style={{ fontSize: '12px', fontWeight: 500, color: C.textSecondary, margin: '2px 0 0' }}>Required work first — stay aligned.</p>
                  </div>
                  {learnProgressLoading ? (
                    <div style={{ padding: '0 20px 16px' }}><Skeleton style={{ height: 96, width: '100%', borderRadius: 12 }} /></div>
                  ) : assignmentRows.length > 0 ? (
                    <div style={{ padding: '0 20px 16px' }}>
                      {assignmentRows.map((a, idx, arr) => {
                        const last = idx === arr.length - 1;
                        const barColor = a.urgency === 'high' ? '#E24B4A' : a.urgency === 'med' ? '#EF9F27' : 'var(--color-border-secondary, var(--sn-border-md))';
                        return (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => router.push(a.href)}
                            style={{
                              width: '100%',
                              display: 'flex',
                              gap: '10px',
                              alignItems: 'center',
                              padding: last ? '9px 0 0' : '9px 0',
                              borderBottom: last ? 'none' : `0.5px solid ${C.borderTertiary}`,
                              background: 'none',
                              borderLeft: 'none',
                              borderRight: 'none',
                              borderTop: 'none',
                              cursor: 'pointer',
                              textAlign: 'left',
                            }}
                          >
                            <div style={{ width: '3px', height: '30px', borderRadius: '2px', flexShrink: 0, background: barColor }} />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <p style={{ fontSize: '13px', fontWeight: 500, color: C.textPrimary, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', margin: 0 }}>{a.title}</p>
                              <p style={{ fontSize: '11px', fontWeight: 500, color: C.textSecondary, margin: '1px 0 0' }}>
                                {a.isRequired ? 'Required' : 'Recommended'}{a.inProg ? ' · in progress' : ' · not started'}
                              </p>
                            </div>
                            <span
                              style={{
                                fontSize: '10px',
                                fontWeight: 500,
                                padding: '2px 7px',
                                borderRadius: '4px',
                                flexShrink: 0,
                                background: a.urgency === 'high' ? '#FCEBEB' : a.urgency === 'med' ? '#FAEEDA' : C.mutedSurface,
                                color: a.urgency === 'high' ? '#A32D2D' : a.urgency === 'med' ? '#633806' : C.textSecondary,
                              }}
                            >
                              {a.urgency === 'high' ? 'Priority' : a.urgency === 'med' ? 'Due soon' : 'Upcoming'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div style={{ padding: '8px 20px 16px' }}>
                      <p style={{ fontSize: '13px', fontWeight: 500, color: C.textSecondary, textAlign: 'center', margin: 0 }}>
                        No open assignments. Your manager can publish a track any time.
                      </p>
                    </div>
                  )}
                </PCard>
              </div>
            </motion.div>

            {skillBars.length > 0 ? (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.16 }}>
                <PCard>
                  <div style={{ padding: '14px 20px 0' }}>
                    <p style={S.eyebrow}>Skills</p>
                    <p style={S.sectionTitle}>Strengths &amp; gaps</p>
                  </div>
                  <div style={S.cardBody}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 32px' }}>
                      {skillBars.map((s) => {
                        const fill = s.value >= 80 ? '#639922' : s.value >= 65 ? 'hsl(var(--primary))' : s.value >= 50 ? '#7F77DD' : '#E24B4A';
                        return (
                          <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <span style={{ width: '110px', flexShrink: 0, fontSize: '12px', fontWeight: 500, color: C.textSecondary }}>{s.label}</span>
                            <div style={{ flex: 1, height: '4px', borderRadius: '2px', background: C.borderTertiary, overflow: 'hidden' }}>
                              <div style={{ height: '100%', width: `${s.value}%`, borderRadius: '2px', background: fill }} />
                            </div>
                            <span style={{ width: '32px', textAlign: 'right', fontSize: '12px', fontWeight: 500, fontVariantNumeric: 'tabular-nums', color: fill }}>{s.value}%</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </PCard>
              </motion.div>
            ) : null}

            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.18 }} style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '14px' }}>
              <PCard>
                <div style={{ padding: '14px 20px 0' }}>
                  <p style={S.eyebrow}>Activity</p>
                  <p style={S.sectionTitle}>Last 5 reps</p>
                </div>
                <div style={{ ...S.cardBody, paddingTop: '8px' }}>
                  {recentSessions.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '8px 0' }}>
                      <p style={{ fontSize: '13px', fontWeight: 500, color: C.textSecondary, margin: '0 0 12px' }}>No sessions yet. Start a scored rep.</p>
                      <button type="button" style={S.primaryBtn} onClick={() => router.push('/training')}>
                        Start training →
                      </button>
                    </div>
                  ) : (
                    recentSessions.map((s, idx) => {
                      const last = idx === recentSessions.length - 1;
                      const shortDate = new Date(s.date).toLocaleString('en-US', { month: 'short', day: 'numeric' });
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => router.push(`/sessions/${s.id}`)}
                          style={{
                            width: '100%',
                            display: 'flex',
                            gap: '10px',
                            alignItems: 'center',
                            padding: '8px 0',
                            borderBottom: last ? 'none' : `0.5px solid ${C.borderTertiary}`,
                            background: 'none',
                            borderLeft: 'none',
                            borderRight: 'none',
                            borderTop: 'none',
                            cursor: 'pointer',
                            textAlign: 'left',
                          }}
                        >
                          <div
                            style={{
                              width: '32px',
                              height: '32px',
                              borderRadius: '8px',
                              flexShrink: 0,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '11px',
                              fontWeight: 500,
                              fontVariantNumeric: 'tabular-nums',
                              background: scoreBg(s.score),
                              color: scoreColor(s.score),
                            }}
                          >
                            {s.score != null ? Math.round(s.score) : '—'}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <p style={{ fontSize: '13px', fontWeight: 500, color: C.textPrimary, margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</p>
                            <p style={{ fontSize: '11px', fontWeight: 500, color: C.textSecondary, margin: '1px 0 0' }}>
                              {s.company} · {shortDate}
                            </p>
                          </div>
                          <span style={{ fontSize: '13px', fontWeight: 500, fontVariantNumeric: 'tabular-nums', color: scoreColor(s.score) }}>
                            {s.score != null ? `${Math.round(s.score)}%` : '—'}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </PCard>

              <PCard>
                <div style={S.cardHead}>
                  <div>
                    <p style={S.eyebrow}>Replay</p>
                    <p style={S.sectionTitle}>Last session · moments</p>
                  </div>
                  {latestSession ? (
                    <button type="button" style={S.cardLink} onClick={() => router.push(`/sessions/${latestSession.id}`)}>Full review →</button>
                  ) : null}
                </div>
                <div style={S.cardBody}>
                  {latestSession ? (
                    <>
                      <div
                        role="presentation"
                        onClick={() => router.push(`/sessions/${latestSession.id}`)}
                        style={{ display: 'flex', gap: '10px', alignItems: 'center', padding: '10px 12px', background: C.mutedSurface, border: `0.5px solid ${C.borderTertiary}`, borderRadius: '10px', marginBottom: '10px', cursor: 'pointer' }}
                      >
                        <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: C.cardSurface, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <Play style={{ width: 14, height: 14, color: C.textMuted }} />
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p style={{ fontSize: '13px', fontWeight: 500, color: C.textPrimary, margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{latestSession.name}</p>
                          <p style={{ fontSize: '11px', fontWeight: 500, color: C.textSecondary, margin: '1px 0 0' }}>
                            {latestSession.company} · {new Date(latestSession.date).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                            {latestSession.score != null ? ` · ${latestSession.score}%` : ''}
                          </p>
                        </div>
                        {latestSession.score != null ? (
                          <span style={{ fontSize: '17px', fontWeight: 500, color: scoreColor(latestSession.score), flexShrink: 0 }}>{latestSession.score}%</span>
                        ) : null}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {replayMoments.map((m) => (
                          <div key={m.t + m.label} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '7px 10px', background: C.mutedSurface, border: `0.5px solid ${C.borderTertiary}`, borderRadius: '8px' }}>
                            <span style={{ width: '44px', flexShrink: 0, fontSize: '10px', fontWeight: 500, fontFamily: 'monospace', color: C.textMuted, paddingTop: '1px' }}>{m.t}</span>
                            <span style={{ flex: 1, fontSize: '12px', fontWeight: 500, color: C.textSecondary, lineHeight: 1.45 }}>{m.label}</span>
                            <span
                              style={{
                                fontSize: '9px',
                                fontWeight: 500,
                                padding: '1px 6px',
                                borderRadius: '5px',
                                flexShrink: 0,
                                background: m.kind === 'ok' ? '#EAF3DE' : m.kind === 'warn' ? '#FAEEDA' : '#EEEDFE',
                                color: m.kind === 'ok' ? '#3B6D11' : m.kind === 'warn' ? '#633806' : '#534AB7',
                              }}
                            >
                              {m.kind === 'ok' ? 'Good' : m.kind === 'warn' ? 'Review' : 'Neutral'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p style={{ fontSize: '13px', fontWeight: 500, color: C.textSecondary, textAlign: 'center', padding: '12px 0', margin: 0 }}>No sessions yet.</p>
                  )}
                </div>
              </PCard>
            </motion.div>
          </div>
        )}
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.2 }}>
          <p style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: 500, color: C.textMuted, marginTop: '32px', marginBottom: 0 }}>
            <Clock style={{ width: 12, height: 12, flexShrink: 0, opacity: 0.85 }} />
            Data refreshes as you complete sessions; assignments follow your org&apos;s program.
          </p>
        </motion.div>
      </div>
    </div>
  );
}