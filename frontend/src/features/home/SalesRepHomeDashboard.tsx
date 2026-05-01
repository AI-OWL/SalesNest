'use client';

import { useEffect, useMemo } from 'react';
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
function PCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-xl border border-border bg-card shadow-sm', className)}>
      {children}
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────────── */
export function SalesRepHomeDashboard() {
  const router = useRouter();
  const { user, profile, session, initialized: authInitialized } = useAuthStore();
  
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
    if (summary?.streak_week_days && summary.streak_week_days.length === 7) return summary.streak_week_days;
    const recent = (activityData?.activities ?? []).slice(-7);
    if (recent.length === 0) return Array.from({ length: 7 }, () => false);
    return recent.map((day) => Boolean(day.login || day.training_sessions > 0));
  }, [summary?.streak_week_days, activityData?.activities]);

  const myCohortRank = useMemo(() => {
    const myUserId = summary?.user_id ?? user?.id;
    if (!myUserId) return null;
    const mine = leaderboardEntries.find((entry) => entry.user_id === myUserId);
    return mine?.rank ?? null;
  }, [leaderboardEntries, summary?.user_id, user?.id]);

  if (!authInitialized) return <Skeleton className="h-[600px] w-full rounded-xl" />;

  return (
    <div className="sn-dashboard sn-dashboard-readable relative flex min-h-full flex-1 flex-col overflow-x-hidden bg-background font-sans not-italic">
      
      <div className="relative mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 pb-12 pt-8 sm:px-6 lg:px-8">
        
        {/* ── Header ── */}
        <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-foreground">
              Dashboard
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Welcome back, {firstName}. Here is your sales readiness overview.
            </p>
          </div>

          {/* Top Right Header Actions (Streak, XP, Notifications) */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-sm font-medium text-muted-foreground shadow-sm">
              <Flame className="h-4 w-4 text-orange-500" />
              {/* FIXED: Fallback to 0 */}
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

        {/* ── Primary Action: Current Focus ── */}
        <div 
          role="button"
          onClick={() => router.push('/hatch/learn')}
          className="group mb-8 flex w-full flex-col justify-between overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-all hover:border-[color:var(--sn-dash-brand-border)] sm:flex-row sm:items-center"
        >
          <div className="flex flex-1 items-center gap-5 p-6">
            <div 
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border"
              style={{ backgroundColor: BRAND_BLUE_SUBTLE, borderColor: BRAND_BORDER, color: BRAND_TEXT }}
            >
              <BookOpen className="h-6 w-6" />
            </div>
            <div className="flex-1">
              <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Active Module</p>
              <div className="mt-1 flex items-center justify-between sm:justify-start sm:gap-6">
                <h3 className="text-xl font-semibold text-foreground">
                  {recommendedModule?.title || 'Continue learning'}
                </h3>
                <span className="text-sm font-medium text-muted-foreground">{Math.round(proficiencyPercent)}% Complete</span>
              </div>
              <div className="mt-3 flex items-center gap-3 pr-6">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${proficiencyPercent}%` }}
                    className="h-full rounded-full"
                    style={{ backgroundColor: BRAND_BLUE }}
                  />
                </div>
              </div>
            </div>
          </div>
          <div 
            className="flex items-center justify-center border-t border-border p-4 transition-colors group-hover:bg-muted/30 sm:w-40 sm:border-l sm:border-t-0 sm:p-0"
            style={{ color: BRAND_TEXT }}
          >
            <span className="text-sm font-semibold">Resume</span>
            <ArrowRight className="ml-2 h-5 w-5" />
          </div>
        </div>

        {/* ── Core Metrics Grid (With Added Colors) ── */}
        <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { 
              label: 'Proficiency Index', 
              value: `${Math.round(proficiencyPercent)}%`,
              Icon: Target, 
              color: 'text-blue-400', 
              bg: 'bg-blue-500/10' 
            },
            { 
              label: 'Avg Readiness', 
              value: `${Math.round(summary?.average_score || 0)}%`, // FIXED: Fallback to 0
              Icon: Crosshair, 
              color: 'text-emerald-400', 
              bg: 'bg-emerald-500/10' 
            },
            { 
              label: 'Completed Scenarios', 
              value: String(summary?.total_sessions || 0), // FIXED: Fallback to 0
              Icon: BarChart3, 
              color: 'text-violet-400', 
              bg: 'bg-violet-500/10' 
            },
            { 
              label: 'Peer Rank', 
              value: myCohortRank ? `#${myCohortRank}` : '#-',
              Icon: Users, 
              color: 'text-amber-400', 
              bg: 'bg-amber-500/10' 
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

        {/* ── Dense 3-Column Layout ── */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          
          {/* Left Column: Tasks & Drills */}
          <div className="flex flex-col gap-6 lg:col-span-4">
            {/* Priority Assignments */}
            <PCard className="flex flex-col">
              <div className="border-b border-border px-5 py-4">
                <div className="flex items-center gap-2">
                  <ListChecks className="h-4 w-4 text-muted-foreground" />
                  <h2 className="text-sm font-semibold text-foreground">Required Work</h2>
                </div>
              </div>
              <div className="flex-1 p-2">
                {requiredModules.map((task) => (
                  <div key={task.title} className="group flex cursor-pointer items-center justify-between rounded-lg p-3 transition-colors hover:bg-muted/40">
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

            {/* Recommended Drill */}
            <PCard className="flex flex-col">
              <div className="border-b border-border px-5 py-4">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-muted-foreground" />
                  <h2 className="text-sm font-semibold text-foreground">Recommended Drill</h2>
                </div>
              </div>
              <div className="p-5">
                <h3 className="font-medium text-foreground">
                  {recommendedModule?.title || 'Practice scenario'}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {recommendedModule
                    ? 'Pick up your next required learning module.'
                    : 'Launch a practice scenario to keep your momentum.'}
                </p>
                <button
                  onClick={() =>
                    router.push(
                      recommendedModule ? `/hatch/learn/modules/${recommendedModule.id}` : '/hatch/learn',
                    )
                  }
                  className="mt-4 flex w-full items-center justify-center rounded-lg py-2 text-sm font-medium text-white transition-colors hover:opacity-90"
                  style={{ backgroundColor: BRAND_BLUE }}
                >
                  Launch Scenario
                </button>
              </div>
            </PCard>
          </div>

          {/* Middle Column: Performance */}
          <div className="flex flex-col gap-6 lg:col-span-4">
            {/* Performance Trend (Sleek Sparkline) */}
            <PCard className="flex h-full flex-col">
              <div className="border-b border-border px-5 py-4">
                <div className="flex items-center gap-2">
                  <LineChart className="h-4 w-4 text-muted-foreground" />
                  <h2 className="text-sm font-semibold text-foreground">Readiness Trend</h2>
                </div>
              </div>
              <div className="flex flex-1 flex-col p-6 pt-8">
                <div className="flex items-end gap-2 text-2xl font-semibold text-foreground">
                  {hasTrendData ? `${latestScore}%` : '--'}
                </div>
                
                {/* Vertical bar trend chart */}
                <div className="relative mt-8 flex w-full flex-1 items-center justify-center pb-4">
                  <svg viewBox="0 0 100 60" preserveAspectRatio="none" className="h-[130px] w-full overflow-visible">
                    <defs>
                      <linearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={BRAND_BLUE} stopOpacity="0.95" />
                        <stop offset="100%" stopColor={BRAND_BLUE} stopOpacity="0.35" />
                      </linearGradient>
                    </defs>
                    
                    {/* Minimalist Horizontal Grid Lines */}
                    <line x1="0" y1="10" x2="100" y2="10" stroke="var(--border)" strokeWidth="0.5" strokeDasharray="1 3" />
                    <line x1="0" y1="30" x2="100" y2="30" stroke="var(--border)" strokeWidth="0.5" strokeDasharray="1 3" />
                    <line x1="0" y1="50" x2="100" y2="50" stroke="var(--border)" strokeWidth="0.5" strokeDasharray="1 3" />

                    {hasTrendData ? (
                      <>
                        {trendScores.map((score, i) => {
                          const x = 4 + i * 12;
                          const barHeight = Math.max(2, (score / 100) * 46);
                          const y = 56 - barHeight;
                          return (
                            <rect
                              key={i}
                              x={x}
                              y={y}
                              width="7"
                              height={barHeight}
                              rx="2"
                              fill="url(#barGradient)"
                              opacity={i === trendScores.length - 1 ? 1 : 0.78}
                            >
                              <title>{`${trendPoints[i]?.label || 'Session'}: ${score}%`}</title>
                            </rect>
                          );
                        })}
                        <line
                          x1="0"
                          y1={56 - (avgTrendScore / 100) * 46}
                          x2="100"
                          y2={56 - (avgTrendScore / 100) * 46}
                          stroke={BRAND_BLUE}
                          strokeOpacity="0.45"
                          strokeWidth="1"
                          strokeDasharray="2 2"
                        />
                      </>
                    ) : (
                      <>
                        {trendScores.map((score, i) => {
                          const x = 4 + i * 12;
                          const barHeight = 4;
                          const y = 56 - barHeight;
                          return (
                            <rect
                              key={`empty-${i}`}
                              x={x}
                              y={y}
                              width="7"
                              height={barHeight}
                              rx="2"
                              fill="hsl(var(--muted))"
                              opacity="0.8"
                            >
                              <title>No scored sessions yet. Finish one session to populate your readiness trend.</title>
                            </rect>
                          );
                        })}
                      </>
                    )}
                  </svg>
                </div>
                {!hasTrendData ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    No readiness scores yet. Complete one practice session to see your trend here.
                  </p>
                ) : null}

                <div className="mt-auto flex w-full items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                  <span>{hasTrendData ? `Past ${trendScores.length} Sessions` : 'No scored sessions yet'}</span>
                </div>
              </div>
            </PCard>
          </div>

          {/* Right Column: Consistency & Benchmarking */}
          <div className="flex flex-col gap-6 lg:col-span-4">
            {/* Consistency */}
            <PCard className="flex flex-col">
              <div className="border-b border-border px-5 py-4">
                <div className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-muted-foreground" />
                  <h2 className="text-sm font-semibold text-foreground">Training Consistency</h2>
                </div>
              </div>
              <div className="p-5">
                <div className="flex justify-between">
                  {DAY_LABELS.map((day, i) => (
                    <div key={i} className="flex flex-col items-center gap-2">
                      <span className="text-xs font-medium text-muted-foreground">{day}</span>
                      <div
                        className={cn(
                          'flex h-8 w-8 items-center justify-center rounded-md border',
                          consistencyByDay[i] ? 'border-transparent' : 'border-border bg-muted/30'
                        )}
                        style={consistencyByDay[i] ? { backgroundColor: BRAND_BLUE_SUBTLE, color: BRAND_TEXT } : undefined}
                      >
                        {consistencyByDay[i] ? <CheckCircle2 className="h-5 w-5" /> : <div className="h-1.5 w-1.5 rounded-full bg-muted-foreground/30" />}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </PCard>

            {/* Peer Benchmarking */}
            <PCard className="flex flex-col flex-1">
              <div className="border-b border-border px-5 py-4 flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-muted-foreground" />
                  <h2 className="text-sm font-semibold text-foreground">Peer Benchmarking</h2>
                </div>
              </div>
              <div className="flex-1 p-2">
                {leaderboardEntries.slice(0, 4).map((entry, idx) => (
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