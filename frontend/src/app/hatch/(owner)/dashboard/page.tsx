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
  Sparkles,
  Activity,
  BarChart3,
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

/** Logic for insight colors */
function insightSemantic(type: string): 'advisory' | 'accent' | 'success' | 'neutral' {
  const u = type.toUpperCase();
  if (u.includes('WARN') || u.includes('CRITICAL') || u.includes('RISK') || u.includes('ERROR') || u.includes('URGENT')) return 'advisory';
  if (u.includes('INFO')) return 'accent';
  if (u.includes('SUCCESS') || u.includes('POSITIVE')) return 'success';
  return 'neutral';
}

const INSIGHT_CONFIG: Record<ReturnType<typeof insightSemantic>, { dot: string; bg: string; border: string }> = {
  advisory: { dot: 'bg-amber-500', bg: 'bg-amber-500/5', border: 'border-amber-500/20' },
  accent: { dot: 'bg-blue-500', bg: 'bg-blue-500/5', border: 'border-blue-500/20' },
  success: { dot: 'bg-emerald-500', bg: 'bg-emerald-500/5', border: 'border-emerald-500/20' },
  neutral: { dot: 'bg-muted-foreground/40', bg: 'bg-muted/20', border: 'border-border/40' },
};

function StatCard({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay, ease: [0.4, 0, 0.2, 1] }}
      className={cn(
        'group relative overflow-hidden rounded-3xl border border-border/40 bg-card/50 backdrop-blur-xl transition-all duration-300 hover:border-border/60 hover:bg-card hover:shadow-2xl',
        className
      )}
    >
      {children}
    </motion.div>
  );
}

function CircularProgress({ pct, size = 140 }: { pct: number; size?: number }) {
  const radius = (size - 20) / 2;
  const circumference = 2 * Math.PI * radius;
  
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg className="w-full h-full transform -rotate-90">
        <circle 
          cx={size / 2} 
          cy={size / 2} 
          r={radius} 
          stroke="currentColor" 
          strokeWidth="12" 
          fill="transparent" 
          className="text-muted/20" 
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="url(#progressGradient)"
          strokeWidth="12"
          fill="transparent"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: circumference - (pct / 100) * circumference }}
          transition={{ duration: 2, ease: "easeOut", delay: 0.3 }}
          strokeLinecap="round"
          style={{ filter: 'drop-shadow(0 0 12px rgba(239, 68, 68, 0.4))' }}
        />
        <defs>
          <linearGradient id="progressGradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="hsl(var(--primary))" />
            <stop offset="100%" stopColor="#dc2626" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-black tabular-nums leading-none text-foreground">
          {Math.round(pct)}%
        </span>
        <span className="mt-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Complete
        </span>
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
  const setupNextStep = checklist?.items?.find((i) => !i.completed);

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-gradient-to-br from-background via-background to-muted/20 pb-20 text-foreground">
      {/* Decorative elements */}
      <div className="pointer-events-none fixed inset-0 z-0">
        <div className="absolute top-0 right-0 h-[600px] w-[600px] rounded-full bg-primary/5 blur-3xl" />
        <div className="absolute bottom-0 left-0 h-[600px] w-[600px] rounded-full bg-blue-500/5 blur-3xl" />
      </div>
      
      <div className="relative z-10 mx-auto max-w-[1400px] px-6 pt-12 md:px-12">
        {/* Header */}
        <header className="mb-12">
          <motion.div 
            initial={{ opacity: 0, y: -12 }} 
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between"
          >
            <div className="space-y-5">
              <div className="inline-flex items-center gap-2.5 rounded-full border border-primary/20 bg-primary/5 px-5 py-2.5 backdrop-blur-sm">
                <div className="relative">
                  <Sparkles className="h-4 w-4 text-primary" />
                  <span className="absolute inset-0 animate-ping">
                    <Sparkles className="h-4 w-4 text-primary opacity-75" />
                  </span>
                </div>
                <span className="text-sm font-bold text-primary">Live Ecosystem</span>
              </div>
              
              <div>
                <h1 className="mb-3 text-5xl font-black tracking-tight">
                  Hatch{' '}
                  <span className="bg-gradient-to-r from-muted-foreground to-muted-foreground/60 bg-clip-text text-transparent">
                    Portal
                  </span>
                </h1>
                <p className="max-w-2xl text-lg text-muted-foreground">
                  Real-time intelligence and performance signals for your sales team
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button 
                variant="outline" 
                size="lg"
                className="rounded-2xl border-border/60 shadow-sm hover:shadow-lg transition-all" 
                asChild
              >
                <Link href={paths.teamProgress} className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4" />
                  Full Analytics
                  <ArrowUpRight className="h-4 w-4 opacity-60" />
                </Link>
              </Button>
              <Button
                onClick={loadInsights}
                size="lg"
                className="rounded-2xl bg-gradient-to-r from-primary to-red-600 shadow-xl shadow-primary/30 hover:shadow-2xl hover:shadow-primary/40 transition-all"
              >
                <RefreshCw className={cn('mr-2 h-4 w-4', loadingInsights && 'animate-spin')} />
                Refresh Signals
              </Button>
            </div>
          </motion.div>
        </header>

        {/* Main Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          
          {/* Left Column - Main Stats */}
          <div className="space-y-6 lg:col-span-8">
            
            {/* Team Momentum - Hero Card */}
            <StatCard className="p-8 lg:p-10 bg-gradient-to-br from-card/80 via-card/90 to-primary/5">
              <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-6">
                  <div className="flex items-center gap-4">
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/20 to-primary/10 border border-primary/30 shadow-xl shadow-primary/10">
                      <Target className="h-8 w-8 text-primary" />
                    </div>
                    <div>
                      <h2 className="text-2xl font-black text-foreground">Team Momentum</h2>
                      <p className="text-sm text-muted-foreground">Real-time progress across all modules</p>
                    </div>
                  </div>
                  
                  <div className="space-y-3">
                    <div className="flex items-baseline gap-3">
                      <span className="text-6xl font-black tabular-nums leading-none text-foreground">
                        {Math.round(team?.avg_progress_percent ?? 0)}%
                      </span>
                      <div className="flex items-center gap-2 rounded-full bg-emerald-500/15 px-4 py-2 border border-emerald-500/30">
                        <TrendingUp className="h-4 w-4 text-emerald-600" />
                        <span className="text-sm font-bold text-emerald-700">Tracking positive</span>
                      </div>
                    </div>
                    <p className="text-base font-semibold text-muted-foreground">
                      {team?.total_enrolled ?? 0} sales reps actively training
                    </p>
                  </div>
                </div>
                
                <div className="flex justify-center lg:justify-end">
                  <CircularProgress pct={team?.avg_progress_percent ?? 0} size={180} />
                </div>
              </div>
            </StatCard>

            {/* Stats Row */}
            <div className="grid gap-6 sm:grid-cols-2">
              {/* Total Enrolled */}
              <StatCard delay={0.1} className="p-6">
                <div className="flex items-start justify-between">
                  <div className="space-y-4">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500/20 to-blue-500/10 border border-blue-500/30">
                      <Users className="h-7 w-7 text-blue-600" />
                    </div>
                    <div>
                      <p className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Total Enrolled</p>
                      <p className="mt-2 text-5xl font-black tabular-nums text-foreground">
                        {team?.total_enrolled ?? 0}
                      </p>
                    </div>
                  </div>
                </div>
                <p className="mt-4 text-sm font-medium text-muted-foreground">
                  Active sales representatives
                </p>
              </StatCard>

              {/* Quality Average */}
              <StatCard delay={0.15} className="p-6 border-amber-500/30 bg-gradient-to-br from-amber-500/5 via-card/90 to-card">
                <div className="space-y-4">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500/25 to-amber-500/15 border border-amber-500/40 shadow-xl shadow-amber-500/10">
                    <Zap className="h-7 w-7 text-amber-600" />
                  </div>
                  <div>
                    <p className="text-sm font-bold uppercase tracking-wider text-amber-600">Quality Average</p>
                    <p className="mt-2 text-5xl font-black tabular-nums text-foreground">{avgScore}%</p>
                  </div>
                  <div className="space-y-2">
                    <div className="h-3 overflow-hidden rounded-full bg-amber-500/10">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${avgScore}%` }}
                        transition={{ duration: 1.8, ease: "easeOut", delay: 0.4 }}
                        className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-600 shadow-lg shadow-amber-500/50"
                      />
                    </div>
                    <p className="text-xs font-semibold text-amber-600/80">Team performance score</p>
                  </div>
                </div>
              </StatCard>
            </div>

            {/* Quick Actions */}
            <div className="grid gap-6 sm:grid-cols-2">
              <Link
                href={paths.courseCreate}
                className="group relative overflow-hidden rounded-3xl border border-border/40 bg-gradient-to-br from-muted/40 via-muted/30 to-transparent p-8 shadow-lg transition-all duration-300 hover:border-primary/40 hover:shadow-2xl hover:shadow-primary/10"
              >
                <div className="relative z-10 space-y-4">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/20 to-primary/10 border border-primary/30 shadow-lg transition-transform group-hover:scale-110">
                    <BookOpen className="h-8 w-8 text-primary" />
                  </div>
                  <div>
                    <h3 className="text-xl font-black text-foreground">Create Module</h3>
                    <p className="mt-1 text-sm text-muted-foreground">Build new training content</p>
                  </div>
                </div>
                <ArrowUpRight className="absolute bottom-8 right-8 h-8 w-8 text-muted-foreground/30 transition-all group-hover:text-primary group-hover:translate-x-1 group-hover:-translate-y-1" />
              </Link>

              <Link
                href={paths.invite}
                className="group relative overflow-hidden rounded-3xl border border-border/40 bg-gradient-to-br from-muted/40 via-muted/30 to-transparent p-8 shadow-lg transition-all duration-300 hover:border-blue-500/40 hover:shadow-2xl hover:shadow-blue-500/10"
              >
                <div className="relative z-10 space-y-4">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500/20 to-blue-500/10 border border-blue-500/30 shadow-lg transition-transform group-hover:scale-110">
                    <UserPlus className="h-8 w-8 text-blue-600" />
                  </div>
                  <div>
                    <h3 className="text-xl font-black text-foreground">Invite Reps</h3>
                    <p className="mt-1 text-sm text-muted-foreground">Add team members</p>
                  </div>
                </div>
                <ArrowUpRight className="absolute bottom-8 right-8 h-8 w-8 text-muted-foreground/30 transition-all group-hover:text-blue-600 group-hover:translate-x-1 group-hover:-translate-y-1" />
              </Link>
            </div>

            {/* Setup Progress */}
            {setupIncomplete && checklist && (
              <StatCard delay={0.2} className="p-8 border-primary/30 bg-gradient-to-r from-primary/5 via-card/90 to-card">
                <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex-1 space-y-5">
                    <div className="flex items-center gap-4">
                      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted shadow-lg border border-border">
                        <ListChecks className="h-7 w-7 text-foreground" />
                      </div>
                      <div>
                        <h3 className="text-xl font-black text-foreground">Setup Progress</h3>
                        <p className="text-sm font-semibold tabular-nums text-muted-foreground">
                          {setupCompletedCount} of {setupTotalCount} steps complete
                        </p>
                      </div>
                    </div>
                    <div className="max-w-md">
                      <div className="h-3 overflow-hidden rounded-full bg-muted/50">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${setupPct}%` }}
                          transition={{ duration: 1.5, ease: "easeOut", delay: 0.3 }}
                          className="h-full rounded-full bg-gradient-to-r from-primary to-red-600 shadow-lg shadow-primary/50"
                        />
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col gap-3 sm:items-end">
                    {setupNextStep && (
                      <Button variant="outline" size="lg" className="rounded-2xl shadow-sm" asChild>
                        <Link href={setupNextStep.route} className="flex items-center gap-2">
                          {setupNextStep.label}
                          <ChevronRight className="h-4 w-4" />
                        </Link>
                      </Button>
                    )}
                    <Link href="/hatch/setup" className="text-sm font-semibold text-primary hover:underline">
                      Open setup wizard →
                    </Link>
                  </div>
                </div>
              </StatCard>
            )}

            {/* Activity Feed */}
            <StatCard className="overflow-hidden p-0">
              <div className="flex items-center justify-between border-b border-border/40 bg-muted/20 px-8 py-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 border border-primary/20">
                    <Activity className="h-5 w-5 text-primary" />
                  </div>
                  <h3 className="text-xl font-black text-foreground">Recent Activity</h3>
                </div>
                <Link href={paths.teamProgress} className="text-sm font-bold text-primary hover:underline">
                  View all →
                </Link>
              </div>
              <div className="p-6">
                {loadingProgress ? (
                  <div className="flex justify-center py-16">
                    <Loader2 className="h-10 w-10 animate-spin text-muted-foreground/40" />
                  </div>
                ) : activity.length === 0 ? (
                  <div className="py-16 text-center">
                    <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-2xl bg-muted">
                      <Activity className="h-10 w-10 text-muted-foreground/40" />
                    </div>
                    <p className="text-base font-bold text-foreground">No activity yet</p>
                    <p className="mt-2 text-sm text-muted-foreground">Waiting for rep engagement</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {activity.map((r, i) => (
                      <motion.div
                        key={r.user_id}
                        initial={{ opacity: 0, x: -12 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: i * 0.08, duration: 0.4 }}
                        className="flex items-center gap-5 rounded-2xl border border-border/40 bg-background/50 p-5 transition-all hover:border-border hover:bg-background hover:shadow-lg"
                      >
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/20 to-primary/10 border border-primary/30 text-sm font-black text-primary shadow-lg">
                          {r.full_name?.slice(0, 2).toUpperCase() || '??'}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-base font-bold text-foreground">{r.full_name || r.email}</p>
                          <p className="mt-1 text-sm font-medium text-muted-foreground">
                            {r.completed_modules} modules completed
                          </p>
                        </div>
                        <div className="text-right">
                          <p
                            className="text-2xl font-black tabular-nums"
                            style={{
                              color: (r.avg_score ?? 0) >= 75 ? 'hsl(var(--success))' : 'hsl(var(--warning))',
                            }}
                          >
                            {Math.round(r.avg_score ?? 0)}%
                          </p>
                          <p className="mt-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">Score</p>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>
            </StatCard>
          </div>

          {/* Right Column - Insights */}
          <div className="space-y-6 lg:col-span-4">
            {/* Coaching Engine Header */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
              className="overflow-hidden rounded-3xl bg-gradient-to-br from-primary via-red-600 to-red-700 p-8 text-white shadow-2xl shadow-primary/30"
            >
              <div className="mb-5 flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
                  <Sparkles className="h-6 w-6 text-white" />
                </div>
                <span className="text-sm font-black uppercase tracking-widest">Coaching Engine</span>
              </div>
              <h2 className="mb-3 text-2xl font-black">Automated Insights</h2>
              <p className="text-sm leading-relaxed text-white/90">
                AI-powered analysis of transcriptions and quiz performance to identify coaching opportunities
              </p>
            </motion.div>

            {/* Insights List */}
            <StatCard className="p-6">
              {loadingInsights ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground/40" />
                </div>
              ) : insights.length === 0 ? (
                <div className="py-12 text-center">
                  <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-muted">
                    <Sparkles className="h-8 w-8 text-muted-foreground/40" />
                  </div>
                  <p className="text-sm font-bold text-foreground">No insights yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">Waiting for rep data...</p>
                </div>
              ) : (
                <div className="space-y-5">
                  {insights.slice(0, 3).map((ins, i) => {
                    const sem = insightSemantic(ins.type);
                    const config = INSIGHT_CONFIG[sem];
                    
                    return (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.5 + i * 0.1 }}
                        className={cn(
                          'space-y-3 rounded-2xl border p-5',
                          config.bg,
                          config.border
                        )}
                      >
                        <div className="flex items-center gap-3">
                          <div className={cn('h-3 w-3 shrink-0 rounded-full shadow-lg', config.dot)} />
                          <span className="text-xs font-black uppercase tracking-widest text-muted-foreground">
                            {ins.type}
                          </span>
                        </div>
                        <h4 className="text-sm font-bold leading-snug text-foreground">{ins.headline}</h4>
                        <p className="text-xs leading-relaxed text-muted-foreground">{ins.explanation}</p>
                        {ins.suggested_action && (
                          <p className="text-xs font-bold text-primary">→ {ins.suggested_action}</p>
                        )}
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </StatCard>
          </div>
        </div>
      </div>
    </div>
  );
}