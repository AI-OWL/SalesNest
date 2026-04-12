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
  Zap,
  Activity,
  BarChart3,
  AlertCircle,
  Info,
  CheckCircle2,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import {
  fetchHatchAdminProgress,
  postHatchOwnerInsights,
  type HatchRepProgressRow,
} from '@/features/hatch-admin/api';
import { cn } from '@/lib/utils';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
import { hatchCalmCard } from '@/components/hatch/hatchUiTokens';
import { SectionLabel } from '@/components/ui/section-label';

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

function DashboardCard({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, delay }}
      className={cn(hatchCalmCard(), className)}
    >
      {children}
    </motion.div>
  );
}

function ProgressCircle({ percent, size = 120 }: { percent: number; size?: number }) {
  const radius = (size - 16) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percent / 100) * circumference;

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg className="transform -rotate-90" width={size} height={size}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="currentColor"
          strokeWidth="8"
          fill="none"
          className="text-muted/20"
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="currentColor"
          strokeWidth="8"
          fill="none"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 1, ease: 'easeOut', delay: 0.2 }}
          className="text-primary"
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-semibold tabular-nums">{Math.round(percent)}%</span>
        <span className="text-xs text-muted-foreground">Complete</span>
      </div>
    </div>
  );
}

export default function HatchOwnerDashboardPage() {
  const paths = useHatchSetupPaths();
  const { enhancedDashboard, checklist, initialized, fetchEnhancedDashboard, fetchChecklist } = useHatchAdminStore();
  const [reps, setReps] = useState<HatchRepProgressRow[]>([]);
  const [insights, setInsights] = useState<{ type: string; headline: string; explanation: string; suggested_action?: string | null }[]>([]);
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

  const activity = useMemo(() =>
    [...reps].sort((a, b) => {
      const ta = a.last_active_at ? new Date(a.last_active_at).getTime() : 0;
      const tb = b.last_active_at ? new Date(b.last_active_at).getTime() : 0;
      return tb - ta;
    }).slice(0, 5),
  [reps]);

  const setupIncomplete = Boolean(checklist && !checklist.all_completed);
  const setupCompletedCount = checklist?.completed_count ?? 0;
  const setupTotalCount = checklist?.total_count ?? 0;
  const setupPct = setupTotalCount ? Math.round((setupCompletedCount / setupTotalCount) * 100) : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-10">
      <HatchPageHeader
        badge="Live data"
        title="Training dashboard"
        description="Monitor team performance, Hatch course progress, and coaching signals in one place."
        actions={
          <>
            <Button
              variant="outline"
              className="rounded-full border-border bg-background hover:bg-muted"
              asChild
            >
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

      <div>
        <SectionLabel>Overview</SectionLabel>
        {/* Main Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          
          {/* Left Column */}
          <div className="space-y-6">
            
            {/* Team Progress Card */}
            <DashboardCard className="p-6">
              <div className="mb-6 flex items-start justify-between">
                <div>
                  <div className="mb-1 flex items-center gap-2">
                    <Target className="h-5 w-5 text-primary" />
                    <h2 className="text-lg font-semibold">Team Progress</h2>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Overall completion across all training modules
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div className="space-y-4">
                  <div>
                    <div className="text-4xl font-semibold tabular-nums">
                      {Math.round(team?.avg_progress_percent ?? 0)}%
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <TrendingUp className="h-4 w-4 text-emerald-600" />
                      <span className="text-sm font-medium text-emerald-600">On track</span>
                    </div>
                  </div>
                  <div className="text-sm text-muted-foreground">
                    {team?.total_enrolled ?? 0} sales representatives enrolled
                  </div>
                </div>
                
                <ProgressCircle percent={team?.avg_progress_percent ?? 0} />
              </div>
            </DashboardCard>

            {/* Metrics Grid */}
            <div className="grid grid-cols-2 gap-4">
              <DashboardCard className="p-5">
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 dark:bg-blue-950">
                  <Users className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                </div>
                <div className="text-2xl font-semibold tabular-nums">
                  {team?.total_enrolled ?? 0}
                </div>
                <div className="mt-1 text-sm text-muted-foreground">Active Reps</div>
              </DashboardCard>

              <DashboardCard className="p-5">
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-950">
                  <Zap className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                </div>
                <div className="text-2xl font-semibold tabular-nums">{avgScore}%</div>
                <div className="mt-1 text-sm text-muted-foreground">Avg Quality Score</div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
                  <motion.div
                    className="h-full rounded-full bg-amber-500"
                    initial={{ width: 0 }}
                    animate={{ width: `${avgScore}%` }}
                    transition={{ duration: 1, ease: 'easeOut', delay: 0.3 }}
                  />
                </div>
              </DashboardCard>
            </div>

            {/* Quick Actions */}
            <div className="grid grid-cols-2 gap-4">
              <Link href={paths.courseCreate}>
                <DashboardCard className="group relative cursor-pointer p-5 transition-colors hover:bg-muted/80 dark:hover:bg-muted/50">
                  <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                    <BookOpen className="h-5 w-5 text-primary" />
                  </div>
                  <div className="font-semibold">Create Module</div>
                  <div className="mt-1 text-sm text-muted-foreground">Build new training</div>
                  <ArrowUpRight className="absolute right-5 top-5 h-4 w-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                </DashboardCard>
              </Link>

              <Link href={paths.invite}>
                <DashboardCard className="group relative cursor-pointer p-5 transition-colors hover:bg-muted/80 dark:hover:bg-muted/50">
                  <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 dark:bg-blue-950">
                    <UserPlus className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                  </div>
                  <div className="font-semibold">Invite Reps</div>
                  <div className="mt-1 text-sm text-muted-foreground">Add team members</div>
                  <ArrowUpRight className="absolute right-5 top-5 h-4 w-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                </DashboardCard>
              </Link>
            </div>

            {/* Setup Progress */}
            {setupIncomplete && (
              <DashboardCard className="p-5">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted">
                      <ListChecks className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="font-semibold">Setup Progress</div>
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
                  <Button variant="outline" size="sm" className="w-full" asChild>
                    <Link href="/hatch/setup">
                      Continue Setup
                      <ChevronRight className="ml-1 h-4 w-4" />
                    </Link>
                  </Button>
                </div>
              </DashboardCard>
            )}

            {/* Recent Activity */}
            <DashboardCard>
              <div className="border-b px-5 py-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Activity className="h-5 w-5 text-primary" />
                    <h3 className="font-semibold">Recent Activity</h3>
                  </div>
                  <Link href={paths.teamProgress} className="text-sm font-medium text-primary hover:underline">
                    View all
                  </Link>
                </div>
              </div>
              <div className="p-4">
                {loadingProgress ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                ) : activity.length === 0 ? (
                  <div className="py-8 text-center">
                    <p className="text-sm text-muted-foreground">No recent activity</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {activity.map((r) => (
                      <div
                        key={r.user_id}
                        className="flex items-center gap-4 rounded-lg border p-3 transition-colors hover:bg-muted/80 dark:hover:bg-muted/50"
                      >
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted text-sm font-medium">
                          {r.full_name?.slice(0, 2).toUpperCase() || '??'}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="truncate font-medium">{r.full_name || r.email}</div>
                          <div className="text-xs text-muted-foreground">
                            {r.completed_modules} modules completed
                          </div>
                        </div>
                        <div className="text-right">
                          <div 
                            className="text-lg font-semibold tabular-nums"
                            style={{ color: (r.avg_score ?? 0) >= 75 ? '#10b981' : '#f59e0b' }}
                          >
                            {Math.round(r.avg_score ?? 0)}%
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </DashboardCard>
          </div>

          {/* Right Column - Insights */}
          <div className="space-y-6">
            
            {/* Coaching Engine Header */}
            <DashboardCard className="border-primary/25 bg-primary p-6 text-primary-foreground shadow-md">
              <div className="mb-4 flex items-center gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/10">
                  <BarChart3 className="h-5 w-5" />
                </div>
                <span className="text-sm font-medium uppercase tracking-wide opacity-90">
                  Coaching Engine
                </span>
              </div>
              <h2 className="mb-2 text-2xl font-semibold">AI-Powered Insights</h2>
              <p className="text-sm opacity-90">
                Automated analysis of training data to identify performance trends and coaching opportunities
              </p>
            </DashboardCard>

            {/* Insights List */}
            <div className="space-y-4">
              {loadingInsights ? (
                <DashboardCard className="p-8">
                  <div className="flex justify-center">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                </DashboardCard>
              ) : insights.length === 0 ? (
                <DashboardCard className="p-8 text-center">
                  <p className="text-sm font-medium">No insights available</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Insights will appear as training data accumulates
                  </p>
                </DashboardCard>
              ) : (
                insights.slice(0, 3).map((ins, i) => {
                  const sem = insightSemantic(ins.type);
                  const style = INSIGHT_STYLES[sem];
                  const Icon = style.icon;
                  
                  return (
                    <DashboardCard key={i} className={cn('p-5', style.bg, style.border)}>
                      <div className="mb-3 flex items-start gap-3">
                        <div className={cn('mt-0.5', style.iconColor)}>
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="flex-1">
                          <div className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            {ins.type}
                          </div>
                          <h4 className={cn('mb-2 font-semibold', style.text)}>
                            {ins.headline}
                          </h4>
                          <p className="text-sm text-muted-foreground leading-relaxed">
                            {ins.explanation}
                          </p>
                          {ins.suggested_action && (
                            <div className="mt-3 rounded-md bg-background/50 p-3">
                              <p className="text-sm font-medium text-primary">
                                → {ins.suggested_action}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    </DashboardCard>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}