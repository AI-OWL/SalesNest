'use client';

import { useEffect, useMemo, useState } from 'react';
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
import { cn } from '@/lib/utils';
import { SALES_REP_MOCK_DATA, SALES_REP_MOCK_USER_ID, USE_MOCK_DATA } from '@/features/home/salesRepMockData';

/* ─── constants & helpers ─────────────────────────────────────────────────── */
const DASHBOARD_LB_LIMIT = 8;
const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const LEVEL_NAMES: Record<number, string> = {
  1: 'Rookie', 2: 'Prospector', 3: 'Qualifier', 4: 'Sales Specialist',
  5: 'Account Executive', 6: 'Sales Pro', 7: 'Enterprise Closer', 8: 'Sales Legend',
};

/** Accent for non-brand highlights (sessions icon, assignment stripe) — violet */
const V = {
  color: '#a78bfa',
  strong: '#7F77DD',
};

function initialsFromName(name: string): string {
  return name.trim().split(/\s+/).filter(Boolean).map((w) => w[0]).join('').toUpperCase().slice(0, 2) || '?';
}

function scoreTrendBarFill(score: number): string {
  if (score >= 80) return '#22c55e';
  if (score >= 65) return 'hsl(var(--primary))';
  return '#ef4444';
}

/* ─── Shared UI Styles ───────────────────────────────────────────────────── */
const S = {
  cardHead: {
    padding: '16px 20px 0',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: '12px',
  } as React.CSSProperties,
  cardBody: {
    padding: '0 20px 18px',
  } as React.CSSProperties,
  eyebrow: {
    fontSize: '10px',
    fontWeight: 700,
    letterSpacing: '.12em',
    textTransform: 'uppercase' as const,
    color: 'var(--sn-dash-card-header-muted)',
    marginBottom: '4px',
  } as React.CSSProperties,
  sectionTitle: {
    fontSize: '16px',
    fontWeight: 600,
    color: 'var(--sn-dash-text-primary)',
    lineHeight: 1.2,
  } as React.CSSProperties,
  /** Matches owner / manager dashboard icon wells (sn-dash-brand / --sn-dash-text-brand) */
  sectionIcon: {
    width: '32px',
    height: '32px',
    borderRadius: '10px',
    background: 'var(--sn-dash-brand-subtle)',
    border: '1px solid var(--sn-dash-brand-border)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    color: 'var(--sn-dash-text-brand)',
  } as React.CSSProperties,
  pill: (variant: 'streak' | 'xp' | 'rank') => {
    const map = {
      streak: { bg: 'rgba(251,146,60,0.1)', color: '#fb923c', border: 'rgba(251,146,60,0.2)' },
      xp: {
        bg: 'var(--sn-dash-brand-subtle)',
        color: 'var(--sn-dash-text-brand)',
        border: 'var(--sn-dash-brand-border)',
      },
      rank: { bg: 'rgba(148,163,184,0.1)', color: '#94a3b8', border: 'rgba(148,163,184,0.2)' },
    };
    const c = map[variant];
    return {
      display: 'inline-flex', alignItems: 'center', gap: '6px',
      fontSize: '12px', fontWeight: 600, padding: '6px 12px',
      borderRadius: '20px', border: `1px solid ${c.border}`,
      background: c.bg, color: c.color,
    } as React.CSSProperties;
  },
};

/* ── Card Component ──────────────────────────────────────────────────────── */
/** Same surface as owner/manager dashboard cards (ManagerHomeContent). */
function PCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border border-border/80 bg-card/90 shadow-sm backdrop-blur-sm',
        className,
      )}
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/15 to-transparent"
        aria-hidden
      />
      {children}
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────────── */
export function SalesRepHomeDashboard() {
  const router = useRouter();
  const { user, profile, session, initialized: authInitialized } = useAuthStore();
  const { summary: storeSummary, initialize: initGam, initialized: gamInitialized } = useGamificationStore();
  const [streakWeekOffset, setStreakWeekOffset] = useState(0);

  // Initialize gamification if needed
  useEffect(() => {
    if (authInitialized && user && session && !gamInitialized) void initGam();
  }, [authInitialized, user, session, gamInitialized, initGam]);

  /* ── Queries ── */
  const { data: trainingDash, isPending: trainingDashPending } = useQuery({
    queryKey: trainingDashboardQueryKey(user?.id),
    queryFn: ({ signal }) => getTrainingDashboard(signal),
    enabled: Boolean(user?.id && authInitialized),
  });

  const { data: leaderboardEntriesRaw = [], isPending: leaderboardPending } = useQuery({
    queryKey: ['gamification-leaderboard', 'salesrep', DASHBOARD_LB_LIMIT],
    queryFn: () => getLeaderboard(DASHBOARD_LB_LIMIT),
    enabled: Boolean(user?.id && authInitialized && session && gamInitialized),
  });

  const { data: learnProgress } = useQuery({
    queryKey: ['hatch-learn-progress'],
    queryFn: getProgress,
    enabled: authInitialized,
  });

  /* ── Derived Data ── */
  const summary = USE_MOCK_DATA ? SALES_REP_MOCK_DATA.summary : storeSummary;
  const firstName = (displayNameFromAuth(user, profile)).split(' ')[0] || 'Nandini';
  
  const xpPercent = summary ? (summary.xp_in_level / summary.xp_to_next) * 100 : 0;
  const levelTierName = LEVEL_NAMES[summary?.level ?? 1];

  const recentSessions = useMemo(() => {
    const raw = trainingDash?.recent_sessions || [];
    return (raw as any[]).map(s => mapRawTrainingSessionToDashboardItem(s, new Map()));
  }, [trainingDash]);

  const trendScores = useMemo(() => 
    recentSessions.map(s => s.score).filter((s): s is number => s != null).reverse(), 
    [recentSessions]
  );

  const mainReady = !trainingDashPending && !leaderboardPending && gamInitialized;

  if (!authInitialized) return <Skeleton className="h-[600px] w-full rounded-2xl" />;

  return (
    <div className="sn-dashboard sn-dashboard-readable relative flex min-h-full flex-1 flex-col overflow-x-hidden bg-background font-sans not-italic selection:bg-primary/25">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[min(480px,52vh)] bg-gradient-to-b from-primary/8 via-fuchsia-500/5 to-transparent dark:from-primary/18 dark:via-fuchsia-500/10"
        aria-hidden
      />
      <div className="relative mx-auto flex w-full max-w-[min(100%,92rem)] flex-1 flex-col px-4 pb-10 pt-8 sm:px-5 sm:pt-10 md:px-6 lg:px-8">
        {/* ── Header Section ── */}
        <header className="mb-8 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1">
            <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              Hey, {firstName} 👋
            </h1>
            <p className="text-muted-foreground">
              A focused home for practice, learning, and what to do next — one calm surface, no noise.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <div style={S.pill('streak')}>
              <Flame className="h-4 w-4" /> {summary?.streak_current || 0}d streak
            </div>
            <div style={S.pill('xp')}>
              <Zap className="h-4 w-4" /> {(summary?.xp_total || 0).toLocaleString()} XP
            </div>
            <div style={S.pill('rank')}>
              <Trophy className="h-4 w-4" /> #{summary?.rank || 4}
            </div>
          </div>
        </header>

        {/* ── Level Progress Bar ── */}
        <PCard className="mb-8 p-5">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm font-bold text-foreground">
              Level {summary?.level || 3} — {levelTierName || 'Qualifier'}
            </span>
            <span className="text-xs font-medium text-muted-foreground tabular-nums">
              {summary?.xp_in_level || 320} / {summary?.xp_to_next || 800} XP to next
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${xpPercent}%` }}
              className="h-full rounded-full bg-[var(--sn-dash-brand)]"
            />
          </div>
        </PCard>

        {/* ── Top Stats Grid ── */}
        <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            {
              label: 'Total XP',
              value: (summary?.xp_total || 0).toLocaleString(),
              Icon: Zap,
              color: 'var(--sn-dash-text-brand)',
            },
            { label: 'Avg Score', value: `${Math.round(summary?.average_score || 0)}%`, Icon: Crosshair, color: '#0ea5e9' },
            { label: 'Sessions', value: String(summary?.total_sessions || 0), Icon: BarChart3, color: V.color },
            { label: 'Team Rank', value: `#${summary?.rank || 4}`, Icon: Trophy, color: '#f59e0b' },
          ].map((stat) => (
            <PCard key={stat.label} className="p-4">
              <div
                className="mb-3 flex h-8 w-8 items-center justify-center rounded-lg bg-muted/80"
                style={{ color: stat.color }}
              >
                <stat.Icon className="h-4 w-4" />
              </div>
              <p style={S.eyebrow}>{stat.label}</p>
              <p className="text-2xl font-bold text-foreground">{stat.value}</p>
            </PCard>
          ))}
        </div>

        {/* ── "Continue" Banner ── */}
        <button 
          onClick={() => router.push('/hatch/learn')}
          className="group mb-8 flex w-full items-center gap-4 rounded-2xl border border-violet-500/20 bg-violet-500/5 p-5 text-left transition-all hover:bg-violet-500/10"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-violet-500/30 bg-violet-500/10 text-violet-400">
            <BookOpen className="h-6 w-6" />
          </div>
          <div className="flex-1">
            <p className="text-[10px] font-bold uppercase tracking-widest text-violet-400">Continue where you left off</p>
            <h3 className="text-lg font-bold text-white">Opening & rapport</h3>
            <p className="text-sm text-slate-500">In progress · 38% complete</p>
          </div>
          <ArrowRight className="h-5 w-5 text-violet-500 transition-transform group-hover:translate-x-1" />
        </button>

        {/* ── Dashboard Main Grid ── */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          
          {/* Daily Challenge */}
          <PCard>
            <div style={S.cardHead}>
              <div className="flex items-center gap-3">
                <div style={S.sectionIcon}><CalendarDays className="h-4 w-4" /></div>
                <div>
                  <p style={S.eyebrow}>Today</p>
                  <p style={S.sectionTitle}>Daily challenge</p>
                </div>
              </div>
            </div>
            <div style={S.cardBody} className="space-y-4">
              <div className="space-y-1">
                <p className="font-bold text-foreground">Cold open — no warm-up</p>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Jump straight into a cold outbound scenario with no context clues.
                </p>
              </div>
              <div className="flex items-center gap-4">
                <span
                  className="rounded-full border px-3 py-1 text-xs font-bold"
                  style={{
                    borderColor: 'var(--sn-dash-brand-border)',
                    background: 'var(--sn-dash-brand-subtle)',
                    color: 'var(--sn-dash-text-brand)',
                  }}
                >
                  150 XP
                </span>
                <span className="text-xs text-muted-foreground">12h left today</span>
              </div>
              <Button className="w-full bg-[var(--sn-dash-brand)] font-semibold text-white hover:bg-[var(--sn-dash-brand-hover)]">
                Take the challenge →
              </Button>
            </div>
          </PCard>

          {/* Habits (Streak) */}
          <PCard>
            <div style={S.cardHead}>
              <div className="flex items-center gap-3">
                <div style={S.sectionIcon}><Flame className="h-4 w-4" /></div>
                <div>
                  <p style={S.eyebrow}>Habits</p>
                  <p style={S.sectionTitle}>This week</p>
                </div>
              </div>
              <div className="flex gap-1">
                <button type="button" className="p-1 text-muted-foreground hover:text-foreground">
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button type="button" className="p-1 text-muted-foreground hover:text-foreground">
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div style={S.cardBody} className="space-y-4">
              <p className="text-xs text-muted-foreground">
                Great rhythm — add one more quality rep while you still have runway this week.
              </p>
              <div className="flex justify-between">
                {DAY_LABELS.map((day, i) => (
                  <div key={i} className="flex flex-col items-center gap-2">
                    <span className="text-[10px] font-bold text-muted-foreground/80">{day}</span>
                    <div
                      className={cn(
                        'flex h-8 w-8 items-center justify-center rounded-full border',
                        i < 5 && i !== 2
                          ? 'shadow-[0_0_10px_rgba(79,142,247,0.35)]'
                          : 'border-border bg-muted/40',
                      )}
                      style={
                        i < 5 && i !== 2
                          ? {
                              backgroundColor: 'var(--sn-dash-brand)',
                              borderColor: 'var(--sn-dash-brand-border)',
                            }
                          : undefined
                      }
                    >
                      {i < 5 && i !== 2 ? (
                        <Check className="h-4 w-4 text-white" strokeWidth={3} />
                      ) : (
                        <div className="h-1.5 w-1.5 rounded-full bg-muted-foreground/40" />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </PCard>

          {/* Progress / Score Trend */}
          <PCard>
            <div style={S.cardHead}>
              <div className="flex items-center gap-3">
                <div style={S.sectionIcon}><LineChart className="h-4 w-4" /></div>
                <div>
                  <p style={S.eyebrow}>Progress</p>
                  <p style={S.sectionTitle}>Am I improving?</p>
                </div>
              </div>
            </div>
            <div style={S.cardBody} className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="text-3xl font-bold text-green-500">+14%</span>
                <TrendingUp className="h-6 w-6 text-green-500" />
                <span className="text-xs font-bold text-green-500/80 uppercase tracking-tighter">Trending up</span>
              </div>
              <div className="flex h-12 items-end gap-1.5">
                {[65, 72, 68, 84, 78, 82, 74, 88].map((score, i) => (
                  <div 
                    key={i} 
                    className="flex-1 rounded-sm" 
                    style={{ height: `${score}%`, backgroundColor: scoreTrendBarFill(score) }} 
                  />
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground">Latest: 82% · Avg: 74%</p>
            </div>
          </PCard>

          {/* Leaderboard */}
          <PCard>
            <div style={S.cardHead}>
              <div className="flex items-center gap-3">
                <div style={S.sectionIcon}><Trophy className="h-4 w-4" /></div>
                <div>
                  <p style={S.eyebrow}>Leaderboard</p>
                  <p style={S.sectionTitle}>Team standings</p>
                </div>
              </div>
              <button
                type="button"
                className="dashboard-link text-[11px] text-muted-foreground"
              >
                View all →
              </button>
            </div>
            <div style={S.cardBody} className="space-y-1">
              {[
                { name: 'Jordan', xp: '12,400', rank: 1, color: '#f59e0b' },
                { name: 'Sam', xp: '9,800', rank: 2, color: '#94a3b8' },
                { name: 'Alex', xp: '6,200', rank: 3, color: V.color },
                { name: 'You', xp: '4,820', rank: 4, color: 'var(--sn-dash-text-brand)', isMe: true },
              ].map((entry) => (
                <div
                  key={entry.name}
                  className={cn(
                    'flex items-center gap-3 rounded-lg p-2 transition-colors',
                    entry.isMe
                      ? 'border border-[color:var(--sn-dash-brand-border)] bg-[var(--sn-dash-brand-subtle)]'
                      : 'hover:bg-muted/60',
                  )}
                >
                  <span className="w-4 text-xs font-bold" style={{ color: entry.color }}>
                    {entry.rank}
                  </span>
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-muted text-[10px] font-bold text-foreground">
                    {initialsFromName(entry.name)}
                  </div>
                  <span className="flex-1 text-sm font-semibold text-foreground">{entry.name}</span>
                  <span className="text-xs text-muted-foreground">{entry.xp} XP</span>
                  {entry.isMe && (
                    <span
                      className="rounded-full px-2 py-0.5 text-[9px] font-bold text-white"
                      style={{ backgroundColor: 'var(--sn-dash-brand)' }}
                    >
                      YOU
                    </span>
                  )}
                </div>
              ))}
            </div>
          </PCard>

          {/* Assignments List */}
          <PCard className="lg:col-span-2">
            <div style={S.cardHead}>
              <div className="flex items-center gap-3">
                <div style={S.sectionIcon}><ListChecks className="h-4 w-4" /></div>
                <div>
                  <p style={S.eyebrow}>Assignments</p>
                  <p style={S.sectionTitle}>On your list</p>
                </div>
              </div>
            </div>
            <div className="px-5 pb-4">
              <p className="mb-4 text-xs text-muted-foreground">
                Required work first — stay aligned with your program.
              </p>
              <div className="space-y-3">
                {[
                  { title: 'Opening & rapport', status: 'In progress', urgency: 'Priority', color: '#ef4444' },
                  { title: 'Discovery questioning', status: 'Not started', urgency: 'Due soon', color: '#f59e0b' },
                  { title: 'Objection handling', status: 'Locked', urgency: 'Upcoming', color: V.strong },
                ].map((task) => (
                  <div
                    key={task.title}
                    className="group flex cursor-pointer items-center gap-4 rounded-xl border border-border/60 bg-muted/25 p-3 transition-colors hover:bg-muted/45"
                  >
                    <div className="h-8 w-1 rounded-full" style={{ backgroundColor: task.color }} />
                    <div className="flex-1">
                      <p className="text-sm font-bold text-foreground">{task.title}</p>
                      <p className="text-[11px] text-muted-foreground">Required · {task.status}</p>
                    </div>
                    <span
                      className="rounded-md px-2 py-1 text-[10px] font-bold"
                      style={{ backgroundColor: `${task.color}20`, color: task.color }}
                    >
                      {task.urgency}
                    </span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground transition-colors group-hover:text-foreground" />
                  </div>
                ))}
              </div>
            </div>
          </PCard>

        </div>
      </div>
    </div>
  );
}