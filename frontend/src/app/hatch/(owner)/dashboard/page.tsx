'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  ListChecks,
  Loader2,
  RefreshCw,
  Target,
  UserPlus,
  Users,
  TrendingUp,
  TrendingDown,
  Zap,
  Activity,
  BarChart3,
  AlertCircle,
  Info,
  CheckCircle2,
  Sparkles,
  Trophy,
  Calendar,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/PageHeader';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import {
  fetchHatchAdminProgress,
  postHatchOwnerInsights,
  type HatchRepProgressRow,
} from '@/features/hatch-admin/api';
import { cn } from '@/lib/utils';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';

function insightSemantic(type: string): 'warning' | 'info' | 'success' | 'neutral' {
  const u = type.toUpperCase();
  if (u.includes('WARN') || u.includes('CRITICAL') || u.includes('RISK')) return 'warning';
  if (u.includes('INFO')) return 'info';
  if (u.includes('SUCCESS') || u.includes('POSITIVE')) return 'success';
  return 'neutral';
}

const INSIGHT_STYLES = {
  warning: {
    bg: 'bg-amber-50 dark:bg-amber-950/20',
    border: 'border-amber-200 dark:border-amber-900/30',
    text: 'text-amber-900 dark:text-amber-100',
    icon: AlertCircle,
    iconColor: 'text-amber-600 dark:text-amber-500',
  },
  info: {
    bg: 'bg-blue-50 dark:bg-blue-950/20',
    border: 'border-blue-200 dark:border-blue-900/30',
    text: 'text-blue-900 dark:text-blue-100',
    icon: Info,
    iconColor: 'text-blue-600 dark:text-blue-500',
  },
  success: {
    bg: 'bg-emerald-50 dark:bg-emerald-950/20',
    border: 'border-emerald-200 dark:border-emerald-900/30',
    text: 'text-emerald-900 dark:text-emerald-100',
    icon: CheckCircle2,
    iconColor: 'text-emerald-600 dark:text-emerald-500',
  },
  neutral: {
    bg: 'bg-muted/50',
    border: 'border-border',
    text: 'text-foreground',
    icon: Info,
    iconColor: 'text-muted-foreground',
  },
};

const tableShellClass = cn(
  'overflow-hidden rounded-2xl border border-border bg-card',
  'shadow-[0_1px_2px_hsl(var(--foreground)/0.04),0_8px_24px_hsl(var(--foreground)/0.06)]',
  'dark:shadow-[0_1px_2px_hsl(0_0%_0%/0.2),0_8px_28px_hsl(0_0%_0%/0.35)]',
);

function DashboardCard({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, delay }}
      className={cn(tableShellClass, className)}
      style={{ borderColor: 'var(--sn-border)' }}
    >
      {children}
    </motion.div>
  );
}

function formatShortDate(iso: string | null | undefined) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return '—';
  }
}

export default function HatchOwnerDashboardPage() {
  const paths = useHatchSetupPaths();
  const { enhancedDashboard, checklist, initialized, fetchEnhancedDashboard, fetchChecklist } = useHatchAdminStore();
  const [reps, setReps] = useState<HatchRepProgressRow[]>([]);
  const [insights, setInsights] = useState<
    { type: string; headline: string; explanation: string; suggested_action?: string | null }[]
  >([]);
  const [loadingProgress, setLoadingProgress] = useState(true);
  const [loadingInsights, setLoadingInsights] = useState(false);

  const loadProgress = useCallback(async () => {
    setLoadingProgress(true);
    const res = await fetchHatchAdminProgress();
    if (res.data?.reps) setReps(res.data.reps);
    setLoadingProgress(false);
  }, []);

  const loadInsights = useCallback(async () => {
    setLoadingInsights(true);
    const res = await postHatchOwnerInsights();
    if (res.data?.insights) setInsights(res.data.insights);
    setLoadingInsights(false);
  }, []);

  useEffect(() => {
    if (!initialized) fetchEnhancedDashboard();
    fetchChecklist();
    loadProgress();
    loadInsights();
  }, [initialized, fetchEnhancedDashboard, fetchChecklist, loadProgress, loadInsights]);

  const team = enhancedDashboard?.team_stats;
  const avgScore = useMemo(() => {
    if (!reps.length) return 0;
    return Math.round(reps.reduce((a, r) => a + (r.avg_score ?? 0), 0) / reps.length);
  }, [reps]);

  const activity = useMemo(
    () =>
      [...reps].sort((a, b) => {
        const ta = a.last_active_at ? new Date(a.last_active_at).getTime() : 0;
        const tb = b.last_active_at ? new Date(b.last_active_at).getTime() : 0;
        return tb - ta;
      }).slice(0, 8),
    [reps],
  );

  const setupIncomplete = Boolean(checklist && !checklist.all_completed);
  const setupCompletedCount = checklist?.completed_count ?? 0;
  const setupTotalCount = checklist?.total_count ?? 0;
  const setupPct = setupTotalCount ? Math.round((setupCompletedCount / setupTotalCount) * 100) : 0;

  const teamIntelligence = useMemo(() => {
    const n = reps.length;
    const started = reps.filter((r) => (r.completed_modules ?? 0) > 0).length;
    const chronological = [...reps].sort((a, b) => {
      const ta = a.last_active_at ? new Date(a.last_active_at).getTime() : 0;
      const tb = b.last_active_at ? new Date(b.last_active_at).getTime() : 0;
      return ta - tb;
    });
    const withScoresChron = chronological.filter((r) => (r.avg_score ?? 0) > 0);
    const last5 = withScoresChron.slice(-5);
    const last5Avg =
      last5.length > 0
        ? Math.round(last5.reduce((sum, r) => sum + (r.avg_score ?? 0), 0) / last5.length)
        : null;
    const trend =
      last5Avg != null && avgScore > 0
        ? last5Avg > avgScore
          ? ('up' as const)
          : last5Avg < avgScore
            ? ('down' as const)
            : ('flat' as const)
        : ('flat' as const);
    const trendBars = withScoresChron.slice(-12).map((r) => ({
      id: r.user_id,
      score: Math.round(r.avg_score ?? 0),
    }));

    const bullets: string[] = [];
    if (n > 0 && started < n) {
      bullets.push(
        `${n - started} rep${n - started === 1 ? '' : 's'} have not completed a module yet — follow up from Team progress.`,
      );
    }
    if (trend === 'up' && last5Avg != null) {
      bullets.push(
        `Recently active reps average ${last5Avg}% vs ${avgScore}% team baseline — momentum looks positive.`,
      );
    } else if (trend === 'down' && last5Avg != null && avgScore > 0) {
      bullets.push(
        `Recent activity averages ${last5Avg}%, below the ${avgScore}% team baseline — dig into analytics for weak spots.`,
      );
    }
    if (bullets.length === 0 && n > 0) {
      bullets.push('Open Full analytics to compare per-rep completion and quality scores.');
    }
    if (insights.length > 0) {
      bullets.push('Use Refresh on AI coaching insights for a fresh narrative on this data.');
    }

    return {
      n,
      started,
      last5Avg,
      trend,
      trendBars,
      bullets: bullets.slice(0, 4),
    };
  }, [reps, avgScore, insights]);

  const statStrip = useMemo(
    () => [
      {
        label: 'Avg course progress',
        value: `${Math.round(team?.avg_progress_percent ?? 0)}%`,
        icon: Target,
        hint: 'Team average',
      },
      {
        label: 'Enrolled reps',
        value: String(team?.total_enrolled ?? 0),
        icon: Users,
        hint: 'On Hatch training',
      },
      {
        label: 'Avg quality',
        value: reps.length ? `${avgScore}%` : '—',
        icon: Trophy,
        hint: reps.length ? 'Across reps with data' : 'No rep data yet',
      },
      {
        label: setupIncomplete ? 'Setup complete' : 'AI insights',
        value: setupIncomplete ? `${setupPct}%` : String(insights.length),
        icon: setupIncomplete ? ListChecks : Sparkles,
        hint: setupIncomplete ? `${setupCompletedCount}/${setupTotalCount} steps` : 'Ready to review',
      },
    ],
    [
      team?.avg_progress_percent,
      team?.total_enrolled,
      avgScore,
      reps.length,
      setupIncomplete,
      setupPct,
      setupCompletedCount,
      setupTotalCount,
      insights.length,
    ],
  );

  return (
    <div className="mx-auto w-full max-w-[1380px] space-y-6 pb-8">
      <PageHeader
        title="Training dashboard"
        subtitle="Monitor team performance, Hatch course progress, and coaching signals."
        backHref="/hatch/admin"
        backLabel="Back to Hatch"
        icon={<BarChart3 className="h-5 w-5" style={{ color: 'var(--sn-red)' }} />}
        actions={
          <>
            <Button variant="outline" className="rounded-full border-border bg-background hover:bg-muted" asChild>
              <Link href={paths.teamProgress}>
                <BarChart3 className="mr-2 h-4 w-4" />
                Full analytics
              </Link>
            </Button>
            <Button
              className="rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 font-bold shadow-lg shadow-violet-900/30 hover:brightness-110"
              onClick={loadInsights}
              disabled={loadingInsights}
            >
              <RefreshCw className={cn('mr-2 h-4 w-4', loadingInsights && 'animate-spin')} />
              Refresh insights
            </Button>
          </>
        }
      />

      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        className={cn(
          'relative overflow-hidden rounded-2xl border p-5 shadow-xl sm:p-6',
          'border-border bg-gradient-to-br from-slate-50 via-card to-slate-100/70',
          'dark:border-white/10 dark:bg-[linear-gradient(145deg,#161c2c_0%,hsl(var(--card))_50%,#0f141f_100%)]',
        )}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.2] dark:opacity-30"
          style={{
            background: 'radial-gradient(ellipse 70% 50% at 0% 0%, rgba(229,57,53,0.15), transparent 55%)',
          }}
        />
        <div className="relative grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          {statStrip.map(({ label, value, icon: Icon, hint }) => (
            <div
              key={label}
              className={cn(
                'rounded-xl border px-4 py-3 backdrop-blur-sm transition-colors',
                'border-border bg-white/70 hover:bg-white/90',
                'dark:border-white/10 dark:bg-black/25 dark:hover:border-white/15',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{label}</span>
                <Icon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
              </div>
              <p className="mt-1 text-2xl font-black tabular-nums tracking-tight text-foreground dark:text-zinc-50">
                {value}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>
            </div>
          ))}
        </div>
      </motion.div>

      {!loadingProgress && (reps.length > 0 || insights.length > 0) && (
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className={cn(
            'overflow-hidden rounded-2xl border shadow-lg',
            'border-border bg-card',
            'dark:border-violet-500/20 dark:bg-[linear-gradient(165deg,rgba(22,28,44,0.98)_0%,hsl(var(--card))_55%,#121826_100%)]',
          )}
        >
          <div className="border-b border-border px-5 py-4 dark:border-white/10 sm:px-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-foreground dark:text-zinc-100">
                  <Sparkles className="h-5 w-5 text-violet-600 dark:text-violet-400" />
                  Team coaching picture
                </h2>
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground dark:text-zinc-400">
                  A quick read on coverage and momentum before you open analytics or the rep list.
                </p>
              </div>
              <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-violet-800 dark:text-violet-200">
                Team
              </span>
            </div>
          </div>
          <div className="grid gap-5 p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
            <div className="rounded-xl border border-border bg-muted/40 p-4 dark:border-white/10 dark:bg-black/20">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Started training</p>
              <p className="mt-2 text-3xl font-black text-foreground dark:text-zinc-100">
                {teamIntelligence.started}
                <span className="text-lg font-semibold text-muted-foreground">/{teamIntelligence.n || '—'}</span>
              </p>
              <p className="mt-1 text-xs text-muted-foreground dark:text-zinc-400">
                Reps with at least one module completed.
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-4 dark:border-white/10 dark:bg-black/20">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Momentum</p>
              <div className="mt-2 flex items-center gap-2">
                {teamIntelligence.trend === 'up' ? (
                  <TrendingUp className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
                ) : teamIntelligence.trend === 'down' ? (
                  <TrendingDown className="h-6 w-6 text-amber-600 dark:text-amber-400" />
                ) : (
                  <Target className="h-6 w-6 text-muted-foreground dark:text-zinc-500" />
                )}
                <div>
                  <p className="text-lg font-bold text-foreground dark:text-zinc-100">
                    {teamIntelligence.last5Avg != null ? `${teamIntelligence.last5Avg}%` : '—'}
                  </p>
                  <p className="text-[11px] text-muted-foreground dark:text-zinc-500">
                    Last up to 5 active reps vs {avgScore || '—'}% team avg
                  </p>
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-4 sm:col-span-2 lg:col-span-1 dark:border-white/10 dark:bg-black/20">
              <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                <BarChart3 className="h-3.5 w-3.5" />
                Rep scores (last 12)
              </p>
              <div className="flex h-14 items-end gap-1">
                {teamIntelligence.trendBars.length === 0 ? (
                  <span className="text-xs text-muted-foreground dark:text-zinc-500">
                    Scores will appear as reps complete attempts.
                  </span>
                ) : (
                  teamIntelligence.trendBars.map((b) => (
                    <div
                      key={b.id}
                      className="min-w-[6px] flex-1 rounded-t-sm bg-gradient-to-t from-violet-600/80 to-fuchsia-500/90 opacity-90"
                      style={{ height: `${Math.max(12, (b.score / 100) * 100)}%` }}
                      title={`${b.score}%`}
                    />
                  ))
                )}
              </div>
            </div>
          </div>
          {teamIntelligence.bullets.length > 0 && (
            <ul className="space-y-2 border-t border-border px-5 py-4 dark:border-white/10 sm:px-6">
              {teamIntelligence.bullets.map((line, i) => (
                <li key={i} className="flex gap-2 text-sm leading-relaxed text-foreground/90 dark:text-zinc-300">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-500 dark:bg-violet-400" />
                  {line}
                </li>
              ))}
            </ul>
          )}
        </motion.section>
      )}

      <div
        className={cn(
          'grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-stretch lg:gap-6',
          'lg:min-h-0 lg:h-[min(720px,calc(100dvh-12rem))]',
        )}
      >
        <div className="flex min-h-0 flex-col gap-6 overflow-hidden lg:h-full">
          <div className="grid shrink-0 grid-cols-2 gap-4">
            <Link href={paths.courseCreate}>
              <DashboardCard className="group relative cursor-pointer p-5 transition-colors hover:bg-muted/55 dark:hover:bg-muted/25" delay={0.02}>
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                  <BookOpen className="h-5 w-5 text-primary" />
                </div>
                <div className="font-semibold">Create module</div>
                <div className="mt-1 text-sm text-muted-foreground">Build new training</div>
                <ArrowUpRight className="absolute right-5 top-5 h-4 w-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
              </DashboardCard>
            </Link>

            <Link href={paths.invite}>
              <DashboardCard className="group relative cursor-pointer p-5 transition-colors hover:bg-muted/55 dark:hover:bg-muted/25" delay={0.04}>
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 dark:bg-blue-950">
                  <UserPlus className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                </div>
                <div className="font-semibold">Invite reps</div>
                <div className="mt-1 text-sm text-muted-foreground">Add team members</div>
                <ArrowUpRight className="absolute right-5 top-5 h-4 w-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
              </DashboardCard>
            </Link>
          </div>

          {setupIncomplete && (
            <DashboardCard className="shrink-0 p-5" delay={0.06}>
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted">
                    <ListChecks className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="font-semibold">Setup progress</div>
                    <div className="text-sm text-muted-foreground">
                      {setupCompletedCount} of {setupTotalCount} steps complete
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xl font-semibold tabular-nums">{setupPct}%</div>
                </div>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <motion.div
                  className="h-full rounded-full bg-primary"
                  initial={{ width: 0 }}
                  animate={{ width: `${setupPct}%` }}
                  transition={{ duration: 1, ease: 'easeOut' }}
                />
              </div>
              <div className="mt-4">
                <Button variant="outline" size="sm" className="w-full rounded-full" asChild>
                  <Link href="/hatch/setup">
                    Continue setup
                    <ChevronRight className="ml-1 h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </DashboardCard>
          )}

          <div
            className={cn(tableShellClass, 'flex min-h-0 flex-1 flex-col overflow-hidden')}
            style={{ borderColor: 'var(--sn-border)' }}
          >
            <div className="shrink-0 border-b border-border bg-muted/70 px-5 py-4 dark:bg-muted/40 dark:border-white/10">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Activity className="h-5 w-5 text-muted-foreground" />
                  <h3 className="font-semibold text-foreground">Recent activity</h3>
                </div>
                <Link href={paths.teamProgress} className="text-sm font-medium text-primary hover:underline">
                  View all
                </Link>
              </div>
            </div>
            {loadingProgress ? (
              <div className="flex min-h-0 flex-1 items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : activity.length === 0 ? (
              <div className="flex min-h-0 flex-1 items-center justify-center px-5 py-8">
                <p className="text-sm text-muted-foreground">No recent activity yet.</p>
              </div>
            ) : (
              <div className="min-h-0 flex-1 overflow-auto overscroll-contain">
                <table className="w-full min-w-0 table-auto border-collapse text-left">
                  <thead>
                    <tr className="border-b border-border bg-muted/50 dark:bg-muted/30">
                      <th className="px-4 py-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                        Rep
                      </th>
                      <th className="px-4 py-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                        Modules
                      </th>
                      <th className="whitespace-nowrap px-4 py-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                        Last active
                      </th>
                      <th className="whitespace-nowrap px-4 py-3.5 text-right text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                        Score
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {activity.map((r, i) => (
                      <motion.tr
                        key={r.user_id}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.02 }}
                        className={cn(
                          'transition-colors duration-150',
                          'hover:bg-muted/55 dark:hover:bg-muted/25',
                        )}
                      >
                        <td className="px-4 py-3.5 align-middle">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold">
                              {r.full_name?.slice(0, 2).toUpperCase() || '??'}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold leading-snug">{r.full_name || r.email}</p>
                              {r.email && r.full_name ? (
                                <p className="truncate text-xs text-muted-foreground">{r.email}</p>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 align-middle">
                          <span className="text-sm tabular-nums text-muted-foreground">
                            {r.completed_modules}/{r.total_modules}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 text-sm tabular-nums text-muted-foreground">
                            <Calendar className="h-3.5 w-3.5 shrink-0 text-muted-foreground/80" />
                            {formatShortDate(r.last_active_at)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 align-middle text-right">
                          <span
                            className="text-sm font-bold tabular-nums"
                            style={{ color: (r.avg_score ?? 0) >= 75 ? '#10b981' : '#f59e0b' }}
                          >
                            {Math.round(r.avg_score ?? 0)}%
                          </span>
                        </td>
                      </motion.tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="flex min-h-[min(320px,70dvh)] flex-col overflow-hidden lg:h-full lg:min-h-0">
          <DashboardCard className="flex h-full min-h-0 flex-col overflow-hidden" delay={0.06}>
            <div className="shrink-0 border-b border-border px-5 py-4 dark:border-white/10">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="flex items-center gap-2 text-base font-bold text-foreground">
                    <Sparkles className="h-5 w-5 text-violet-600 dark:text-violet-400" />
                    AI coaching insights
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Automated read on training data — refresh when you want a new pass.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0 rounded-full"
                  onClick={loadInsights}
                  disabled={loadingInsights}
                >
                  <RefreshCw className={cn('mr-2 h-4 w-4', loadingInsights && 'animate-spin')} />
                  Refresh
                </Button>
              </div>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 [scrollbar-gutter:stable]">
              {loadingInsights ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : insights.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-sm font-medium">No insights yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">Insights appear as training data accumulates.</p>
                </div>
              ) : (
                insights.map((ins, i) => {
                  const sem = insightSemantic(ins.type);
                  const style = INSIGHT_STYLES[sem];
                  const Icon = style.icon;

                  return (
                    <div
                      key={i}
                      className={cn(
                        'rounded-xl border p-4',
                        style.bg,
                        style.border,
                        'shadow-[0_1px_2px_hsl(var(--foreground)/0.04)]',
                      )}
                    >
                      <div className="flex items-start gap-3">
                        <div className={cn('mt-0.5', style.iconColor)}>
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            {ins.type}
                          </div>
                          <h4 className={cn('mb-2 font-semibold', style.text)}>{ins.headline}</h4>
                          <p className="text-sm leading-relaxed text-muted-foreground">{ins.explanation}</p>
                          {ins.suggested_action ? (
                            <div className="mt-3 rounded-lg border border-border/60 bg-background/50 p-3">
                              <p className="text-sm font-medium text-primary">→ {ins.suggested_action}</p>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </DashboardCard>
        </div>
      </div>
    </div>
  );
}
