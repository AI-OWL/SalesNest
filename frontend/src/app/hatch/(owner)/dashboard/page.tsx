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

const INSIGHT_DOT: Record<ReturnType<typeof insightSemantic>, string> = {
  advisory: 'bg-amber-500',
  accent: 'bg-blue-500',
  success: 'bg-emerald-500',
  neutral: 'bg-muted-foreground/40',
};

function BentoCard({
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
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay, ease: [0.4, 0, 0.2, 1] }}
      className={cn(
        'group relative overflow-hidden rounded-2xl border border-border/60 bg-card p-6 shadow-lg shadow-black/5 backdrop-blur-sm transition-all duration-200 hover:border-border/80 hover:shadow-xl hover:shadow-black/10',
        className
      )}
    >
      {children}
    </motion.div>
  );
}

function CompletionVisual({ pct }: { pct: number }) {
  return (
    <div className="relative flex items-center justify-center w-28 h-28">
      <svg className="w-full h-full transform -rotate-90">
        <circle 
          cx="56" 
          cy="56" 
          r="48" 
          stroke="currentColor" 
          strokeWidth="8" 
          fill="transparent" 
          className="text-white/5" 
        />
        <motion.circle
          cx="56"
          cy="56"
          r="48"
          stroke="currentColor"
          strokeWidth="8"
          fill="transparent"
          strokeDasharray="301.44"
          initial={{ strokeDashoffset: 301.44 }}
          animate={{ strokeDashoffset: 301.44 - (pct / 100) * 301.44 }}
          transition={{ duration: 1.8, ease: "easeOut", delay: 0.2 }}
          className="text-primary drop-shadow-[0_0_8px_rgba(239,68,68,0.5)]"
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold tabular-nums leading-none text-foreground">{Math.round(pct)}%</span>
        <span className="mt-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Complete</span>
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
    <div className="sn-dashboard not-italic font-sans relative min-h-screen overflow-x-hidden pb-16 text-foreground selection:bg-primary/25">
      {/* Ambient background gradient */}
      <div className="pointer-events-none fixed inset-0 z-0 bg-gradient-to-br from-primary/5 via-transparent to-blue-500/5" />
      
      <div className="relative z-10 mx-auto max-w-[1320px] px-5 pt-8 md:px-10">
        {/* Header */}
        <header className="mb-10 flex flex-col gap-5 md:mb-12 md:flex-row md:items-start md:justify-between">
          <motion.div 
            initial={{ opacity: 0, y: 8 }} 
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="min-w-0 space-y-4"
          >
            <div
              className="inline-flex h-9 items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 text-[13px] font-semibold backdrop-blur-sm"
              style={{
                color: 'var(--sn-dash-text-brand)',
              }}
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0 animate-pulse" aria-hidden />
              Live ecosystem
            </div>
            <div>
              <h1
                className="font-bold tracking-tight text-[32px] leading-tight mb-2"
                style={{ color: 'var(--sn-dash-text-primary, var(--foreground))', fontWeight: 700 }}
              >
                Hatch{' '}
                <span style={{ color: 'var(--sn-dash-text-secondary, var(--sn-text-2))' }} className="font-bold">
                  Portal
                </span>
              </h1>
              <p className="max-w-lg text-[15px] font-normal leading-relaxed" style={{ color: 'var(--sn-text-2)' }}>
                Intelligence and signals for your sales force performance.
              </p>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.5 }}
            className="flex shrink-0 flex-wrap gap-3"
          >
            <Button 
              variant="outline" 
              className="h-11 rounded-xl px-5 text-sm font-semibold shadow-sm hover:bg-muted/80 hover:shadow-md transition-all" 
              asChild
            >
              <Link href={paths.teamProgress} className="flex items-center gap-2">
                Full analytics <ArrowUpRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button
              onClick={loadInsights}
              className="h-11 rounded-xl px-5 text-sm font-semibold shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30 transition-all"
            >
              <RefreshCw className={cn('mr-2 h-4 w-4', loadingInsights && 'animate-spin')} />
              Refresh signals
            </Button>
          </motion.div>
        </header>

        {/* Grid */}
        <div className="grid grid-cols-1 grid-rows-auto gap-5 md:grid-cols-4 md:gap-5">
        
          {/* Team momentum - Enhanced */}
          <BentoCard className="flex min-h-[340px] flex-col justify-between md:col-span-2 md:row-span-2 md:min-h-[400px] bg-gradient-to-br from-card via-card to-primary/5">
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border shadow-lg"
                  style={{
                    background: 'var(--sn-dash-brand-subtle)',
                    borderColor: 'var(--sn-dash-brand-border)',
                    boxShadow: '0 4px 12px rgba(239, 68, 68, 0.2)',
                  }}
                >
                  <Target className="h-5 w-5" style={{ color: 'var(--sn-red, var(--sn-dash-brand))' }} aria-hidden />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="section-label mb-1.5 text-base">Team momentum</h3>
                  <p className="text-[13px] font-normal leading-relaxed" style={{ color: 'var(--sn-text-2)' }}>
                    Real-time aggregate progress across all active modules.
                  </p>
                </div>
              </div>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-8 md:gap-10">
              <CompletionVisual pct={team?.avg_progress_percent ?? 0} />
              <div className="space-y-2">
                <span className="text-[36px] font-bold tabular-nums leading-tight text-foreground block">
                  {Math.round(team?.avg_progress_percent ?? 0)}%
                </span>
                <p
                  className="flex items-center gap-1.5 text-sm font-semibold"
                  style={{ color: 'var(--sn-dash-insight-positive)' }}
                >
                  <TrendingUp className="h-4 w-4" aria-hidden /> Tracking positive
                </p>
                <p className="text-xs font-medium text-muted-foreground">
                  {team?.total_enrolled ?? 0} reps enrolled
                </p>
              </div>
            </div>
          </BentoCard>

          {/* Total enrolled - Enhanced */}
          <BentoCard className="md:col-span-1 bg-gradient-to-br from-card to-blue-500/5" delay={0.08}>
            <div className="flex flex-col gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-500/10 border border-blue-500/20">
                <Users className="h-6 w-6 shrink-0 text-blue-400" aria-hidden />
              </div>
              <div>
                <p className="section-label text-sm">Total enrolled</p>
                <p className="mt-2 text-[36px] font-bold tabular-nums leading-tight text-foreground">
                  {team?.total_enrolled ?? 0}
                </p>
              </div>
              <p className="text-xs font-medium" style={{ color: 'var(--sn-text-2)' }}>
                Active sales representatives
              </p>
            </div>
          </BentoCard>

          {/* Quality avg - Enhanced */}
          <BentoCard
            className="md:col-span-1 border-amber-500/30 bg-gradient-to-br from-amber-500/10 to-amber-500/5"
            delay={0.1}
          >
            <div className="flex flex-col gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/20 border border-amber-500/30 shadow-lg shadow-amber-500/10">
                <Zap className="h-6 w-6 shrink-0" style={{ color: 'var(--sn-dash-gold)' }} aria-hidden />
              </div>
              <div>
                <p className="section-label text-sm" style={{ color: 'var(--sn-dash-gold)' }}>
                  Quality avg
                </p>
                <p className="mt-2 text-[36px] font-bold tabular-nums leading-tight text-foreground">{avgScore}%</p>
              </div>
              <div className="space-y-2">
                <div className="h-2 w-full overflow-hidden rounded-full bg-amber-500/10">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${avgScore}%` }}
                    transition={{ duration: 1.5, ease: "easeOut", delay: 0.3 }}
                    className="h-full rounded-full shadow-[0_0_8px_rgba(245,158,11,0.5)]"
                    style={{ background: 'var(--sn-dash-gold)' }}
                  />
                </div>
                <p className="text-xs font-medium text-amber-400/80">
                  Team performance score
                </p>
              </div>
            </div>
          </BentoCard>

          {/* Quick actions - Enhanced */}
          <div className="grid grid-cols-2 gap-4 md:col-span-2 md:gap-5">
            <Link
              href={paths.courseCreate}
              className="group relative flex flex-col rounded-2xl border border-border/60 bg-gradient-to-br from-muted/40 to-muted/20 p-6 shadow-sm transition-all duration-300 hover:border-primary/30 hover:bg-gradient-to-br hover:from-primary/10 hover:to-primary/5 hover:shadow-lg hover:shadow-primary/10"
            >
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 border border-primary/20 transition-transform group-hover:scale-110 group-hover:shadow-lg group-hover:shadow-primary/20">
                <BookOpen className="h-5 w-5 shrink-0" style={{ color: 'var(--sn-dash-text-brand)' }} aria-hidden />
              </div>
              <p className="text-base font-semibold text-foreground">New module</p>
              <p className="mt-1 text-xs font-medium text-muted-foreground">Create training content</p>
              <ArrowUpRight className="absolute bottom-6 right-6 h-5 w-5 opacity-30 transition-all group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
            <Link
              href={paths.invite}
              className="group relative flex flex-col rounded-2xl border border-border/60 bg-gradient-to-br from-muted/40 to-muted/20 p-6 shadow-sm transition-all duration-300 hover:border-blue-500/30 hover:bg-gradient-to-br hover:from-blue-500/10 hover:to-blue-500/5 hover:shadow-lg hover:shadow-blue-500/10"
            >
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-500/10 border border-blue-500/20 transition-transform group-hover:scale-110 group-hover:shadow-lg group-hover:shadow-blue-500/20">
                <UserPlus className="h-5 w-5 shrink-0 text-blue-400" aria-hidden />
              </div>
              <p className="text-base font-semibold text-foreground">Invite reps</p>
              <p className="mt-1 text-xs font-medium text-muted-foreground">Add team members</p>
              <ArrowUpRight className="absolute bottom-6 right-6 h-5 w-5 opacity-30 transition-all group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </div>

          {/* Setup progress - Enhanced */}
          {setupIncomplete && checklist ? (
            <BentoCard className="!p-6 md:col-span-4 bg-gradient-to-r from-card via-card to-primary/5 border-primary/20" delay={0.12}>
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 flex-1 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/80 shadow-sm">
                      <ListChecks className="h-5 w-5" strokeWidth={2} aria-hidden />
                    </div>
                    <div className="min-w-0">
                      <p className="section-label text-base">Setup progress</p>
                      <p className="mt-1 text-sm font-medium tabular-nums" style={{ color: 'var(--sn-text-2)' }}>
                        {setupCompletedCount} of {setupTotalCount} complete
                      </p>
                    </div>
                  </div>
                  <div className="h-2 max-w-md overflow-hidden rounded-full bg-muted/50 shadow-inner">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${setupPct}%` }}
                      transition={{ duration: 1.2, ease: "easeOut", delay: 0.2 }}
                      className="h-full rounded-full shadow-[0_0_8px_rgba(239,68,68,0.5)]"
                      style={{ background: 'var(--sn-red, var(--sn-dash-brand))' }}
                    />
                  </div>
                </div>
                <div className="flex shrink-0 flex-col gap-3 sm:items-end">
                  {setupNextStep ? (
                    <Button variant="outline" className="h-11 w-full rounded-xl text-sm font-semibold shadow-sm hover:shadow-md transition-all sm:w-auto" asChild>
                      <Link href={setupNextStep.route} className="flex items-center justify-center gap-2">
                        <span className="truncate">{setupNextStep.label}</span>
                        <ChevronRight className="h-4 w-4 shrink-0 opacity-70" />
                      </Link>
                    </Button>
                  ) : null}
                  <Link href="/hatch/setup" className="dashboard-link text-center text-sm font-medium hover:text-primary transition-colors sm:text-right">
                    Open setup wizard →
                  </Link>
                </div>
              </div>
            </BentoCard>
          ) : null}

          {/* Activity feed - Enhanced */}
          <div className="md:col-span-3">
            <BentoCard className="h-full !p-0 overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-border/60 bg-muted/20 px-6 py-4">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 border border-primary/20">
                    <TrendingUp className="h-4 w-4 shrink-0" style={{ color: 'var(--sn-dash-text-brand)' }} aria-hidden />
                  </div>
                  <h3 className="section-label m-0 text-base">Activity feed</h3>
                </div>
                <Link href={paths.teamProgress} className="dashboard-link inline-flex shrink-0 items-center gap-1 text-sm font-medium hover:text-primary transition-colors">
                  View all →
                </Link>
              </div>
              <div className="px-3 pb-4 pt-2">
                {loadingProgress ? (
                  <div className="flex justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin opacity-30" aria-hidden />
                  </div>
                ) : activity.length === 0 ? (
                  <div className="py-12 text-center">
                    <p className="text-sm font-medium text-muted-foreground">No activity yet</p>
                    <p className="mt-1 text-xs text-muted-foreground/70">Waiting for rep engagement</p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {activity.map((r, i) => (
                      <motion.div
                        key={r.user_id}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: i * 0.06, duration: 0.3 }}
                        className="session-dash-row flex items-center gap-4 rounded-xl p-4 transition-all hover:bg-muted/40"
                      >
                        <div
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xs font-bold tabular-nums shadow-sm"
                          style={{
                            background: 'var(--sn-dash-brand-subtle)',
                            color: 'var(--sn-dash-text-brand)',
                            border: '1px solid var(--sn-dash-brand-border)',
                          }}
                        >
                          {r.full_name?.slice(0, 2).toUpperCase() || '??'}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-foreground">{r.full_name || r.email}</p>
                          <p className="text-xs font-medium mt-0.5" style={{ color: 'var(--sn-text-2)' }}>
                            {r.completed_modules} modules completed
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p
                            className="text-base font-bold tabular-nums"
                            style={{
                              color:
                                (r.avg_score ?? 0) >= 75
                                  ? 'var(--sn-dash-insight-positive)'
                                  : 'var(--sn-dash-insight-advisory)',
                            }}
                          >
                            {Math.round(r.avg_score ?? 0)}%
                          </p>
                          <p className="text-[11px] font-medium mt-0.5" style={{ color: 'var(--sn-dash-text-tertiary)' }}>
                            Score
                          </p>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>
            </BentoCard>
          </div>

          {/* Insights column - Enhanced */}
          <div className="space-y-5 md:col-span-1">
            {/* Coaching engine header */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              className="rounded-2xl p-6 text-white shadow-xl"
              style={{ 
                background: 'linear-gradient(135deg, var(--sn-red, var(--sn-dash-brand)) 0%, #dc2626 100%)',
              }}
            >
              <div className="mb-4 flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 backdrop-blur-sm">
                  <Sparkles className="h-4 w-4 shrink-0 text-white" aria-hidden />
                </div>
                <span className="text-xs font-bold uppercase tracking-wider text-white/90">Coaching engine</span>
              </div>
              <h3 className="text-lg font-bold leading-tight text-white mb-2">Automated insights</h3>
              <p className="text-[13px] font-normal leading-relaxed text-white/85">
                AI analysis of transcriptions and quiz data to find performance gaps.
              </p>
            </motion.div>

            {/* Insights cards */}
            <BentoCard className="!p-5">
              <div className="space-y-6">
                {insights.slice(0, 3).map((ins, i) => {
                  const sem = insightSemantic(ins.type);
                  return (
                    <motion.div 
                      key={i} 
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.4 + i * 0.1 }}
                      className="space-y-2 pb-6 border-b border-border/50 last:border-0 last:pb-0"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className={cn('h-2 w-2 shrink-0 rounded-full shadow-lg', INSIGHT_DOT[sem])} />
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                          {ins.type}
                        </span>
                      </div>
                      <p className="text-sm font-semibold leading-snug text-foreground">{ins.headline}</p>
                      <p className="text-xs font-normal leading-relaxed text-muted-foreground">
                        {ins.explanation}
                      </p>
                      {ins.suggested_action && (
                        <p className="text-xs font-medium text-primary/80 mt-2">
                          → {ins.suggested_action}
                        </p>
                      )}
                    </motion.div>
                  );
                })}
                {insights.length === 0 && !loadingInsights && (
                  <div className="py-10 text-center">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-muted">
                      <Sparkles className="h-6 w-6 text-muted-foreground/40" />
                    </div>
                    <p className="text-sm font-medium text-muted-foreground">No insights yet</p>
                    <p className="mt-1 text-xs text-muted-foreground/70">Waiting for rep data…</p>
                  </div>
                )}
                {loadingInsights && (
                  <div className="flex justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground/50" />
                  </div>
                )}
              </div>
            </BentoCard>
          </div>
        </div>
      </div>
    </div>
  );
}