'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Crosshair,
  LineChart,
  ListChecks,
  Target,
  Activity,
  Users,
  Flame,
  Zap,
  Bell,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart as RechartsBarChart,
  CartesianGrid,
  Line,
  LineChart as RechartsLineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { displayNameFromAuth } from '@/lib/utils/display';
import { api } from '@/lib/api/authFetch';
import { getTrainingDashboard } from '@/features/training/api';
import { trainingDashboardQueryKey } from '@/features/training/dashboardQuery';
import { getProgress, type ModuleSummary } from '@/features/hatch-learning/api';
import { getUserActivity } from '@/features/gamification/api';
import { mapRawTrainingSessionToDashboardItem } from '@/features/training/DashboardRecentSessions';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/* ─── Helpers ────────────────────────────────────────────────────────────── */
const BRAND_BLUE = 'var(--sn-dash-brand)';
const BRAND_BLUE_SUBTLE = 'var(--sn-dash-brand-subtle)';
const BRAND_TEXT = 'var(--sn-dash-text-brand)';
const BRAND_BORDER = 'var(--sn-dash-brand-border)';

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function toLocalDateKey(value: Date | string): string {
  const d = value instanceof Date ? value : new Date(value);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

type CohortLeaderboardEntry = {
  user_id: string;
  rank: number;
  name: string;
  quiz_avg_score: number;
};

function initialsFromName(name: string): string {
  return name.trim().split(/\s+/).filter(Boolean).map((w) => w[0]).join('').toUpperCase().slice(0, 2) || '?';
}

/* ─── Card Component ─────────────────────────────────────────────────────── */
function PCard({
  children,
  className,
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-border/70 bg-card/95 shadow-[0_12px_40px_-24px_rgba(15,23,42,0.55)] backdrop-blur-sm',
        className,
      )}
      style={style}
    >
      {children}
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────────── */
export function SalesRepHomeDashboard() {
  const router = useRouter();
  const { user, profile, session, initialized: authInitialized } = useAuthStore();
  const [timeGreeting, setTimeGreeting] = useState<string>('Hi');
  
  // RESTORED: Real data store
  const { summary: storeSummary, initialize: initGam, initialized: gamInitialized } = useGamificationStore();

  // RESTORED: Initialization hook for live data
  useEffect(() => {
    if (authInitialized && user && session && !gamInitialized) {
      void initGam();
    }
  }, [authInitialized, user, session, gamInitialized, initGam]);

  /* ── Queries ── */
  const { data: trainingDash } = useQuery({
    queryKey: trainingDashboardQueryKey(user?.id),
    queryFn: ({ signal }) => getTrainingDashboard(signal),
    enabled: Boolean(user?.id && authInitialized),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
  });

  const { data: learnProgressResult } = useQuery({
    queryKey: ['hatch-learn-progress', user?.id],
    queryFn: getProgress,
    enabled: Boolean(user?.id && authInitialized),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
  });
  const learnProgress = learnProgressResult?.data ?? null;

  const { data: leaderboardEntries = [] } = useQuery({
    queryKey: ['sales-rep-home-cohort-leaderboard', user?.id],
    queryFn: async () => {
      const res = await api.get<CohortLeaderboardEntry[]>('/api/hatch/leaderboard');
      return res.data ?? [];
    },
    enabled: Boolean(user?.id && authInitialized),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
  });

  const { data: activityData } = useQuery({
    queryKey: ['sales-rep-home-activity', user?.id],
    queryFn: () => getUserActivity(14),
    enabled: Boolean(user?.id && authInitialized),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
  });

  /* ── Derived Data ── */
  const summary = trainingDash?.gamification ?? storeSummary;
  const firstName = (displayNameFromAuth(user, profile)).split(' ')[0] || 'Nandini';
  
  const recentSessions = useMemo(() => {
    const raw = trainingDash?.recent_sessions || [];
    return (raw as any[]).map(s => mapRawTrainingSessionToDashboardItem(s, new Map()));
  }, [trainingDash]);

  const trendPoints = useMemo(() => {
    if (recentSessions.length === 0) return [] as Array<{ score: number; label: string }>;
    return recentSessions
      .map((s) => ({
        score: s.score || 0,
        label: new Date(s.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      }))
      .reverse()
      .slice(-8);
  }, [recentSessions]);
  const hasTrendData = trendPoints.length > 0;
  const trendScores = hasTrendData ? trendPoints.map((p) => p.score) : Array.from({ length: 8 }, () => 0);
  const latestScore = hasTrendData ? trendPoints[trendPoints.length - 1]?.score || 0 : 0;
  const avgTrendScore = hasTrendData
    ? Math.round(trendScores.reduce((acc, score) => acc + score, 0) / trendScores.length)
    : 0;
  const trendChartData = useMemo(
    () =>
      hasTrendData
        ? trendPoints.map((p) => ({ label: p.label, score: Math.round(p.score) }))
        : Array.from({ length: 8 }, (_, i) => ({ label: `S${i + 1}`, score: 0 })),
    [trendPoints, hasTrendData],
  );
  const scoreDistributionData = useMemo(() => {
    if (!hasTrendData) {
      return [
        { range: '0-39', count: 0 },
        { range: '40-59', count: 0 },
        { range: '60-79', count: 0 },
        { range: '80-100', count: 0 },
      ];
    }
    const buckets = [
      { range: '0-39', count: 0 },
      { range: '40-59', count: 0 },
      { range: '60-79', count: 0 },
      { range: '80-100', count: 0 },
    ];
    trendScores.forEach((score) => {
      if (score < 40) buckets[0].count += 1;
      else if (score < 60) buckets[1].count += 1;
      else if (score < 80) buckets[2].count += 1;
      else buckets[3].count += 1;
    });
    return buckets;
  }, [trendScores, hasTrendData]);

  const proficiencyPercent =
    typeof learnProgress?.progress_percent === 'number'
      ? Math.max(0, Math.min(100, learnProgress.progress_percent))
      : summary && summary.xp_to_next > 0
        ? Math.min(100, (summary.xp_in_level / summary.xp_to_next) * 100)
        : 0;

  const requiredModules = useMemo(() => {
    const modules = learnProgress?.modules ?? [];
    return modules
      .filter((m: ModuleSummary) => m.progress_status !== 'completed')
      .sort((a: ModuleSummary, b: ModuleSummary) => a.order_index - b.order_index)
      .slice(0, 3);
  }, [learnProgress?.modules]);

  const recommendedModule = requiredModules[0] ?? null;

  const consistencyByDay = useMemo(() => {
    const recent = (activityData?.activities ?? []).slice(-7);
    const today = new Date();
    const todayKey = toLocalDateKey(today);

    // Build current local week (Mon -> Sun), so labels always align with the right day.
    const monday = new Date(today);
    const dayOfWeek = monday.getDay(); // 0=Sun..6=Sat
    const daysFromMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    monday.setDate(monday.getDate() - daysFromMonday);
    const weekDates = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return toLocalDateKey(d);
    });

    // Training-day signal from gamification activity endpoint (completed call/training sessions only).
    const trainingByDate = new Map(
      recent.map((day) => [day.date, Boolean(day.training_sessions > 0)] as const),
    );

    // Course-day signal from Hatch learning touches (module progress updates).
    const moduleTouchedDates = new Set(
      (learnProgress?.modules ?? [])
        .map((m) => m.last_touched_at)
        .filter((v): v is string => Boolean(v))
        .map((v) => toLocalDateKey(v)),
    );

    // Prefer explicit daily activity; also mark day active if learner touched any module that day.
    // Never show activity for future local days in the current week.
    return weekDates.map((date) => {
      if (date > todayKey) return false;
      return Boolean(trainingByDate.get(date) || moduleTouchedDates.has(date));
    });
  }, [activityData?.activities, learnProgress?.modules]);

  const myCohortRank = useMemo(() => {
    const myUserId = summary?.user_id ?? user?.id;
    if (!myUserId) return null;
    const mine = leaderboardEntries.find((entry) => entry.user_id === myUserId);
    return mine?.rank ?? null;
  }, [leaderboardEntries, summary?.user_id, user?.id]);
  const myCohortEntry = useMemo(() => {
    const myUserId = summary?.user_id ?? user?.id;
    if (!myUserId) return null;
    return leaderboardEntries.find((entry) => entry.user_id === myUserId) ?? null;
  }, [leaderboardEntries, summary?.user_id, user?.id]);
  const topThreeCohort = useMemo(() => leaderboardEntries.slice(0, 3), [leaderboardEntries]);
  const isMeInTopThree = useMemo(
    () => Boolean(myCohortEntry && topThreeCohort.some((entry) => entry.user_id === myCohortEntry.user_id)),
    [myCohortEntry, topThreeCohort],
  );

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) {
      setTimeGreeting('Good morning');
    } else if (hour >= 12 && hour < 17) {
      setTimeGreeting('Good afternoon');
    } else if (hour >= 17 && hour < 21) {
      setTimeGreeting('Good evening');
    } else {
      setTimeGreeting('Good night');
    }
  }, []);

  if (!authInitialized) return <Skeleton className="h-[600px] w-full rounded-xl" />;

  return (
    <div className="sn-dashboard sn-dashboard-readable relative flex min-h-full flex-1 flex-col overflow-x-hidden bg-background font-sans not-italic">
      <div className="relative mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 pb-12 pt-8 sm:px-6 lg:px-8">
        
        {/* ── Header ── */}
        <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p
              className="mb-2 inline-flex rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em]"
              style={{ borderColor: BRAND_BORDER, color: BRAND_TEXT, backgroundColor: BRAND_BLUE_SUBTLE }}
            >
              Sales Readiness
            </p>
            <h1 className="text-3xl font-semibold tracking-tight text-foreground">
              {timeGreeting}, {firstName}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Welcome back, {firstName}. Here is your sales readiness overview.
            </p>
          </div>

          {/* Top Right Header Actions (Streak, XP, Notifications) */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 rounded-full border border-border bg-card/90 px-3 py-1.5 text-sm font-medium text-muted-foreground shadow-sm">
              <Flame className="h-4 w-4 text-orange-500" />
              <span>{summary?.streak_current || 0}</span>
            </div>
            <div 
              className="flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium"
              style={{ backgroundColor: BRAND_BLUE_SUBTLE, borderColor: BRAND_BORDER, color: BRAND_TEXT }}
            >
              <Zap className="h-4 w-4" fill="currentColor" />
              {/* FIXED: Fallback to 0 */}
              <span>{(summary?.xp_total || 0).toLocaleString()} XP</span>
            </div>
            <button className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-sm transition-colors hover:bg-muted hover:text-foreground">
              <Bell className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* ── Core Metrics Grid (With Added Colors) ── */}
        <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { 
              label: 'Proficiency Index', 
              value: `${Math.round(proficiencyPercent)}%`,
              Icon: Target, 
              color: 'text-blue-400', 
              bg: 'bg-[color:var(--sn-dash-brand-subtle)]' 
            },
            { 
              label: 'Avg Readiness', 
              value: `${Math.round(summary?.average_score || 0)}%`, // FIXED: Fallback to 0
              Icon: Crosshair, 
              color: 'text-emerald-400', 
              bg: 'bg-[color:var(--sn-dash-brand-subtle)]' 
            },
            { 
              label: 'Completed Scenarios', 
              value: String(summary?.total_sessions || 0), // FIXED: Fallback to 0
              Icon: BarChart3, 
              color: 'text-violet-400', 
              bg: 'bg-[color:var(--sn-dash-brand-subtle)]' 
            },
            { 
              label: 'Peer Rank', 
              value: myCohortRank ? `#${myCohortRank}` : '#-',
              Icon: Users, 
              color: 'text-amber-400', 
              bg: 'bg-[color:var(--sn-dash-brand-subtle)]' 
            },
          ].map((stat) => (
            <PCard key={stat.label} className="p-5">
              <div className="mb-4 flex items-center gap-3">
                <div className={cn("flex h-8 w-8 items-center justify-center rounded-md", stat.bg, stat.color)}>
                  <stat.Icon className="h-4 w-4" />
                </div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{stat.label}</p>
              </div>
              <p className="text-3xl font-medium text-foreground">{stat.value}</p>
            </PCard>
          ))}
        </div>

        <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <PCard className="h-full p-5">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <LineChart className="h-4 w-4" style={{ color: BRAND_TEXT }} />
                  <h2 className="text-sm font-semibold text-foreground">Performance Trend</h2>
                </div>
                <span className="text-xs text-muted-foreground">
                  {hasTrendData ? `Avg ${avgTrendScore}%` : 'No scored sessions yet'}
                </span>
              </div>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <RechartsLineChart data={trendChartData} margin={{ left: -16, right: 8, top: 8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.4} />
                    <XAxis dataKey="label" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} width={30} />
                    <Tooltip
                      formatter={(value) => [`${Number(value) || 0}%`, 'Score']}
                      contentStyle={{ borderRadius: 10, border: '1px solid hsl(var(--border))', background: 'hsl(var(--card))' }}
                      labelStyle={{ color: 'hsl(var(--muted-foreground))' }}
                    />
                    <Line
                      type="monotone"
                      dataKey="score"
                      stroke={hasTrendData ? BRAND_BLUE : 'hsl(var(--border))'}
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                      activeDot={{ r: 4 }}
                    />
                  </RechartsLineChart>
                </ResponsiveContainer>
              </div>
              {!hasTrendData ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  No scored sessions yet. Hover points to inspect default values.
                </p>
              ) : null}
            </PCard>
          </div>

          <div className="lg:col-span-4">
            <PCard className="h-full p-5">
              <div className="mb-4 flex items-center gap-2">
                <BarChart3 className="h-4 w-4" style={{ color: BRAND_TEXT }} />
                <h2 className="text-sm font-semibold text-foreground">Score Distribution</h2>
              </div>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <RechartsBarChart data={scoreDistributionData} margin={{ left: -16, right: 4, top: 8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.4} />
                    <XAxis dataKey="range" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} width={24} />
                    <Tooltip
                      formatter={(value) => [`${Number(value) || 0}`, 'Sessions']}
                      contentStyle={{ borderRadius: 10, border: '1px solid hsl(var(--border))', background: 'hsl(var(--card))' }}
                      labelStyle={{ color: 'hsl(var(--muted-foreground))' }}
                    />
                    <Bar dataKey="count" fill={hasTrendData ? BRAND_BLUE : 'hsl(var(--border))'} radius={[6, 6, 0, 0]} />
                  </RechartsBarChart>
                </ResponsiveContainer>
              </div>
              {!hasTrendData ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  Hover each bucket to see default 0 values.
                </p>
              ) : null}
            </PCard>
          </div>
        </div>

        {/* ── Lower area: reference layout structure ── */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <PCard
              className="flex h-full flex-col justify-between overflow-hidden p-6"
              style={{
                background: `linear-gradient(135deg, hsl(var(--card)) 0%, ${BRAND_BLUE_SUBTLE} 100%)`,
                border: '1px solid hsl(var(--border))',
                boxShadow: '0 12px 30px -24px rgba(15,23,42,0.55)',
              }}
            >
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">Current Mission</p>
                <h3 className="mt-3 text-3xl font-semibold text-foreground">
                  {recommendedModule?.title || 'Continue learning'}
                </h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  Continue your path to mastery. This module is weighted heavily for your next assessment.
                </p>
              </div>
              <div className="mt-6 flex items-center justify-between gap-3">
                <div className="h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-muted">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${proficiencyPercent}%` }}
                    className="h-full rounded-full"
                    style={{ backgroundColor: BRAND_BLUE }}
                  />
                </div>
                <button
                  onClick={() =>
                    router.push(
                      recommendedModule ? `/hatch/learn/modules/${recommendedModule.id}` : '/hatch/learn',
                    )
                  }
                  className="inline-flex shrink-0 items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold text-white"
                  style={{ backgroundColor: BRAND_BLUE }}
                >
                  Resume Learning
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </PCard>
          </div>

          <div className="flex h-full flex-col gap-6 lg:col-span-4">
            <PCard className="flex flex-1 flex-col">
              <div className="border-b border-border px-5 py-4">
                <div className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4" style={{ color: BRAND_TEXT }} />
                  <h2 className="text-sm font-semibold text-foreground">Training Activity</h2>
                </div>
              </div>
              <div className="p-5">
                <div className="flex justify-between">
                  {DAY_LABELS.map((day, i) => (
                    <div key={i} className="flex flex-col items-center gap-2">
                      <span className="text-xs font-medium text-muted-foreground">{day}</span>
                      <div
                        className={cn(
                          'flex h-8 w-8 items-center justify-center rounded-full border',
                          consistencyByDay[i] ? 'border-transparent' : 'border-border bg-muted/30'
                        )}
                        style={consistencyByDay[i] ? { backgroundColor: 'rgba(249, 115, 22, 0.16)', color: '#f97316' } : undefined}
                      >
                        {consistencyByDay[i] ? (
                          <Flame className="h-4 w-4" fill="currentColor" />
                        ) : (
                          <div className="h-1.5 w-1.5 rounded-full bg-muted-foreground/30" />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </PCard>

            <PCard className="flex flex-1 flex-col">
              <div className="border-b border-border px-5 py-4">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4" style={{ color: BRAND_TEXT }} />
                  <h2 className="text-sm font-semibold text-foreground">Smart Recommendation</h2>
                </div>
              </div>
              <div className="p-5">
                <p className="text-xs text-muted-foreground">Based on your recent learning activity</p>
                <h3 className="mt-1 font-medium text-foreground">
                  {recommendedModule?.title || 'Practice scenario'}
                </h3>
                <button
                  onClick={() =>
                    router.push(
                      recommendedModule ? `/hatch/learn/modules/${recommendedModule.id}` : '/hatch/learn',
                    )
                  }
                  className="mt-4 flex w-full items-center justify-center rounded-xl py-2.5 text-sm font-semibold text-white transition-colors hover:opacity-90"
                  style={{ backgroundColor: BRAND_BLUE }}
                >
                  Start Drill
                </button>
              </div>
            </PCard>
          </div>

          {/* Priority assignments */}
          <div className="lg:col-span-6">
            <PCard className="flex h-full flex-col">
              <div className="border-b border-border px-5 py-4">
                <div className="flex items-center gap-2">
                  <ListChecks className="h-4 w-4" style={{ color: BRAND_TEXT }} />
                  <h2 className="text-sm font-semibold text-foreground">Required Work</h2>
                </div>
              </div>
              <div className="flex-1 p-2">
                {requiredModules.map((task) => (
                  <div key={task.title} className="group flex cursor-pointer items-center justify-between rounded-xl p-3 transition-colors hover:bg-muted/40">
                    <div className="flex items-center gap-3">
                      <div
                        className="h-2 w-2 rounded-full"
                        style={{
                          backgroundColor:
                            task.progress_status === 'in_progress' ? BRAND_BLUE : '#64748b',
                        }}
                      />
                      <div>
                        <p className="text-sm font-medium text-foreground">{task.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {task.progress_status === 'in_progress' ? 'In progress' : 'Pending'}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted-foreground/50 transition-colors group-hover:text-foreground" />
                  </div>
                ))}
                {requiredModules.length === 0 ? (
                  <div className="rounded-lg p-3 text-sm text-muted-foreground">No pending modules.</div>
                ) : null}
              </div>
            </PCard>
          </div>

          {/* Cohort top 3 + you */}
          <div className="lg:col-span-6">
            <PCard className="flex h-full min-h-[360px] flex-col">
              <div className="border-b border-border px-5 py-4 flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4" style={{ color: BRAND_TEXT }} />
                  <h2 className="text-sm font-semibold text-foreground">Cohort Top 3</h2>
                </div>
              </div>
              <div className="flex-1 p-2">
                {topThreeCohort.map((entry, idx) => (
                  <div
                    key={entry.user_id}
                    className={cn(
                      'flex items-center gap-3 rounded-lg p-3',
                      entry.user_id === summary?.user_id ? 'border' : 'hover:bg-muted/30 border border-transparent'
                    )}
                    style={
                      entry.user_id === summary?.user_id
                        ? { backgroundColor: BRAND_BLUE_SUBTLE, borderColor: BRAND_BORDER }
                        : undefined
                    }
                  >
                    <span 
                      className="w-4 text-xs font-bold text-muted-foreground"
                      style={entry.user_id === summary?.user_id ? { color: BRAND_TEXT } : undefined}
                    >
                      {entry.rank || idx + 1}
                    </span>
                    <div 
                      className="flex h-7 w-7 items-center justify-center rounded-md bg-muted text-[10px] font-bold text-foreground border border-border"
                      style={entry.user_id === summary?.user_id ? { backgroundColor: 'transparent', borderColor: BRAND_TEXT, color: BRAND_TEXT } : undefined}
                    >
                      {initialsFromName(entry.name || 'Unknown')}
                    </div>
                    <span 
                      className="flex-1 text-sm font-medium text-foreground"
                      style={entry.user_id === summary?.user_id ? { color: BRAND_TEXT } : undefined}
                    >
                      {entry.name || 'Unknown'}
                    </span>
                    <span 
                      className="text-xs text-muted-foreground"
                      style={entry.user_id === summary?.user_id ? { color: BRAND_TEXT, opacity: 0.8 } : undefined}
                    >
                      {Math.round(entry.quiz_avg_score || 0)} Avg Quiz
                    </span>
                  </div>
                ))}
                {!isMeInTopThree && myCohortEntry ? (
                  <>
                    <div className="my-2 border-t border-border/70" />
                    <div
                      className="flex items-center gap-3 rounded-lg border p-3"
                      style={{ backgroundColor: BRAND_BLUE_SUBTLE, borderColor: BRAND_BORDER }}
                    >
                      <span className="w-4 text-xs font-bold" style={{ color: BRAND_TEXT }}>
                        {myCohortEntry.rank ?? myCohortRank ?? '-'}
                      </span>
                      <div
                        className="flex h-7 w-7 items-center justify-center rounded-md border text-[10px] font-bold"
                        style={{ borderColor: BRAND_TEXT, color: BRAND_TEXT }}
                      >
                        {initialsFromName(myCohortEntry.name || firstName)}
                      </div>
                      <span className="flex-1 text-sm font-semibold" style={{ color: BRAND_TEXT }}>
                        {myCohortEntry.name || 'You'}
                      </span>
                      <span className="rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider" style={{ borderColor: BRAND_TEXT, color: BRAND_TEXT }}>
                        You
                      </span>
                    </div>
                  </>
                ) : null}
                {leaderboardEntries.length === 0 ? (
                  <div className="rounded-lg p-3 text-sm text-muted-foreground">Leaderboard data not available yet.</div>
                ) : null}
              </div>
            </PCard>
          </div>
        </div>
      </div>
    </div>
  );
}