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
  accent: 'bg-primary',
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
      transition={{ duration: 0.35, delay, ease: [0.4, 0, 0.2, 1] }}
      className={cn(
        'group relative overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-sm',
        className
      )}
    >
      {children}
    </motion.div>
  );
}

function CompletionVisual({ pct }: { pct: number }) {
  return (
    <div className="relative flex items-center justify-center w-24 h-24">
      <svg className="w-full h-full transform -rotate-90">
        <circle cx="48" cy="48" r="40" stroke="currentColor" strokeWidth="6" fill="transparent" className="text-white/5" />
        <motion.circle
          cx="48"
          cy="48"
          r="40"
          stroke="currentColor"
          strokeWidth="6"
          fill="transparent"
          strokeDasharray="251.2"
          initial={{ strokeDashoffset: 251.2 }}
          animate={{ strokeDashoffset: 251.2 - (pct / 100) * 251.2 }}
          transition={{ duration: 1.5, ease: "easeOut" }}
          className="text-primary"
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-lg font-bold tabular-nums leading-none text-foreground">{Math.round(pct)}%</span>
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
    <div className="sn-dashboard not-italic font-sans relative min-h-screen overflow-x-hidden pb-12 text-foreground selection:bg-primary/25">
      <div className="relative z-10 mx-auto max-w-[1280px] px-4 pt-6 md:px-8">
        {/* --- Header (matches home dashboard scale) --- */}
        <header className="mb-8 flex flex-col gap-4 md:mb-10 md:flex-row md:items-start md:justify-between">
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="min-w-0 space-y-3">
            <div
              className="inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold"
              style={{
                borderColor: 'var(--sn-dash-brand-border)',
                color: 'var(--sn-dash-text-brand)',
                background: 'var(--sn-dash-brand-subtle)',
              }}
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden />
              Live ecosystem
            </div>
            <h1
              className="font-bold tracking-tight text-[26px] leading-tight"
              style={{ color: 'var(--sn-dash-text-primary, var(--foreground))', fontWeight: 700 }}
            >
              Hatch{' '}
              <span style={{ color: 'var(--sn-dash-text-secondary, var(--sn-text-2))' }} className="font-bold">
                Portal
              </span>
            </h1>
            <p className="max-w-md text-sm font-normal leading-snug" style={{ color: 'var(--sn-text-2)' }}>
              Intelligence and signals for your sales force performance.
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="flex shrink-0 flex-wrap gap-2"
          >
            <Button variant="outline" className="h-10 rounded-[10px] px-4 text-sm font-semibold shadow-none" asChild>
              <Link href={paths.teamProgress} className="flex items-center gap-2">
                Full analytics <ArrowUpRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button
              onClick={loadInsights}
              className="h-10 rounded-[10px] px-4 text-sm font-semibold shadow-none hover:shadow-none active:shadow-none hover:translate-y-0"
            >
              <RefreshCw className={cn('mr-2 h-4 w-4', loadingInsights && 'animate-spin')} />
              Refresh signals
            </Button>
          </motion.div>
        </header>

        {/* --- Grid --- */}
        <div className="grid grid-cols-1 grid-rows-auto gap-4 md:grid-cols-4 md:gap-4">
        
        {/* Team momentum */}
        <BentoCard className="flex min-h-[320px] flex-col justify-between md:col-span-2 md:row-span-2 md:min-h-[380px]">
          <div className="space-y-3">
            <div className="flex items-start gap-2.5">
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border"
                style={{
                  background: 'var(--sn-dash-brand-subtle)',
                  borderColor: 'var(--sn-dash-brand-border)',
                }}
              >
                <Target className="h-4 w-4" style={{ color: 'var(--sn-red, var(--sn-dash-brand))' }} aria-hidden />
              </div>
              <div className="min-w-0">
                <h3 className="section-label mb-1">Team momentum</h3>
                <p className="text-[13px] font-normal leading-snug" style={{ color: 'var(--sn-text-2)' }}>
                  Real-time aggregate progress across all active modules.
                </p>
              </div>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-6 md:gap-8">
            <CompletionVisual pct={team?.avg_progress_percent ?? 0} />
            <div className="space-y-1">
              <span className="text-[28px] font-bold tabular-nums leading-tight text-foreground">
                {Math.round(team?.avg_progress_percent ?? 0)}%
              </span>
              <p
                className="flex items-center gap-1 text-xs font-semibold"
                style={{ color: 'var(--sn-dash-insight-positive)' }}
              >
                <TrendingUp className="h-3.5 w-3.5" aria-hidden /> Tracking positive
              </p>
            </div>
          </div>
        </BentoCard>

        {/* Total enrolled */}
        <BentoCard className="md:col-span-1" delay={0.08}>
          <div className="flex flex-col gap-3">
            <Users className="h-8 w-8 shrink-0 opacity-50" style={{ color: 'var(--sn-text-2)' }} aria-hidden />
            <div>
              <p className="section-label">Total enrolled</p>
              <p className="mt-1 text-[28px] font-bold tabular-nums leading-tight text-foreground">
                {team?.total_enrolled ?? 0}
              </p>
            </div>
            <p className="text-xs font-normal" style={{ color: 'var(--sn-text-2)' }}>
              Active sales representatives
            </p>
          </div>
        </BentoCard>

        {/* Quality avg */}
        <BentoCard
          className="md:col-span-1 border-amber-500/25 bg-amber-500/[0.06]"
          delay={0.1}
        >
          <div className="flex flex-col gap-3">
            <Zap className="h-8 w-8 shrink-0" style={{ color: 'var(--sn-dash-gold)' }} aria-hidden />
            <div>
              <p className="section-label" style={{ color: 'var(--sn-dash-gold)' }}>
                Quality avg
              </p>
              <p className="mt-1 text-[28px] font-bold tabular-nums leading-tight text-foreground">{avgScore}%</p>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${avgScore}%` }}
                className="h-full rounded-full"
                style={{ background: 'var(--sn-dash-gold)' }}
              />
            </div>
          </div>
        </BentoCard>

        {/* Quick actions */}
        <div className="grid grid-cols-2 gap-3 md:col-span-2 md:gap-4">
          <Link
            href={paths.courseCreate}
            className="group relative flex flex-col rounded-2xl border border-border bg-muted/40 p-5 transition-colors hover:bg-muted/70"
          >
            <BookOpen className="h-5 w-5 shrink-0" style={{ color: 'var(--sn-dash-text-brand)' }} aria-hidden />
            <p className="mt-2 text-sm font-semibold text-foreground">New module</p>
            <ArrowUpRight className="absolute bottom-5 right-5 h-4 w-4 opacity-30 transition-opacity group-hover:opacity-80" />
          </Link>
          <Link
            href={paths.invite}
            className="group relative flex flex-col rounded-2xl border border-border bg-muted/40 p-5 transition-colors hover:bg-muted/70"
          >
            <UserPlus className="h-5 w-5 shrink-0" style={{ color: 'var(--sn-dash-text-brand)' }} aria-hidden />
            <p className="mt-2 text-sm font-semibold text-foreground">Invite reps</p>
            <ArrowUpRight className="absolute bottom-5 right-5 h-4 w-4 opacity-30 transition-opacity group-hover:opacity-80" />
          </Link>
        </div>

        {setupIncomplete && checklist ? (
          <BentoCard className="!p-5 md:col-span-4" delay={0.12}>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-border bg-muted">
                    <ListChecks className="h-4 w-4" strokeWidth={2} aria-hidden />
                  </div>
                  <div className="min-w-0">
                    <p className="section-label">Setup progress</p>
                    <p className="mt-0.5 text-[13px] font-normal tabular-nums" style={{ color: 'var(--sn-text-2)' }}>
                      {setupCompletedCount} of {setupTotalCount} complete
                    </p>
                  </div>
                </div>
                <div className="h-1.5 max-w-md overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${setupPct}%`, background: 'var(--sn-red, var(--sn-dash-brand))' }}
                  />
                </div>
              </div>
              <div className="flex shrink-0 flex-col gap-2 sm:items-end">
                {setupNextStep ? (
                  <Button variant="outline" className="h-10 w-full rounded-[10px] text-sm font-semibold sm:w-auto" asChild>
                    <Link href={setupNextStep.route} className="flex items-center justify-center gap-2">
                      <span className="truncate">{setupNextStep.label}</span>
                      <ChevronRight className="h-4 w-4 shrink-0 opacity-70" />
                    </Link>
                  </Button>
                ) : null}
                <Link href="/hatch/setup" className="dashboard-link text-center text-sm sm:text-right">
                  Open setup wizard →
                </Link>
              </div>
            </div>
          </BentoCard>
        ) : null}

        {/* Activity */}
        <div className="md:col-span-3">
          <BentoCard className="h-full !p-0">
            <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
              <div className="flex min-w-0 items-center gap-2">
                <TrendingUp className="h-4 w-4 shrink-0" style={{ color: 'var(--sn-dash-text-brand)' }} aria-hidden />
                <h3 className="section-label m-0">Activity feed</h3>
              </div>
              <Link href={paths.teamProgress} className="dashboard-link inline-flex shrink-0 items-center gap-1">
                View all →
              </Link>
            </div>
            <div className="px-2 pb-4 pt-1">
              {loadingProgress ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-7 w-7 animate-spin opacity-30" aria-hidden />
                </div>
              ) : (
                <div className="space-y-0.5">
                  {activity.map((r, i) => (
                    <motion.div
                      key={r.user_id}
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.04 }}
                      className="session-dash-row flex items-center gap-3 rounded-[10px] p-3 transition-colors"
                    >
                      <div
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums"
                        style={{
                          background: 'var(--sn-dash-brand-subtle)',
                          color: 'var(--sn-dash-text-brand)',
                        }}
                      >
                        {r.full_name?.slice(0, 2).toUpperCase() || '??'}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-foreground">{r.full_name || r.email}</p>
                        <p className="text-xs font-normal" style={{ color: 'var(--sn-text-2)' }}>
                          {r.completed_modules} modules finished
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p
                          className="text-sm font-bold tabular-nums"
                          style={{
                            color:
                              (r.avg_score ?? 0) >= 75
                                ? 'var(--sn-dash-insight-positive)'
                                : 'var(--sn-dash-insight-advisory)',
                          }}
                        >
                          {Math.round(r.avg_score ?? 0)}%
                        </p>
                        <p className="text-[11px] font-normal" style={{ color: 'var(--sn-dash-text-tertiary)' }}>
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

        {/* Insights */}
        <div className="space-y-4 md:col-span-1">
          <div
            className="rounded-2xl p-5 text-white shadow-none"
            style={{ background: 'var(--sn-red, var(--sn-dash-brand))' }}
          >
            <div className="mb-3 flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-white/90" aria-hidden />
              <span className="text-xs font-semibold uppercase tracking-wide text-white/85">Coaching engine</span>
            </div>
            <h3 className="text-base font-bold leading-tight text-white">Automated insights</h3>
            <p className="mt-1 text-[13px] font-normal leading-snug text-white/80">
              AI analysis of transcriptions and quiz data to find performance gaps.
            </p>
          </div>

          <BentoCard className="!p-4">
            <div className="space-y-5">
              {insights.slice(0, 3).map((ins, i) => {
                const sem = insightSemantic(ins.type);
                return (
                  <div key={i} className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <div className={cn('h-1.5 w-1.5 shrink-0 rounded-full', INSIGHT_DOT[sem])} />
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {ins.type}
                      </span>
                    </div>
                    <p className="text-sm font-semibold leading-snug text-foreground">{ins.headline}</p>
                    <p className="text-xs font-normal leading-relaxed text-muted-foreground line-clamp-2">
                      {ins.explanation}
                    </p>
                  </div>
                );
              })}
              {insights.length === 0 && !loadingInsights && (
                <p className="py-6 text-center text-xs font-normal" style={{ color: 'var(--sn-text-2)' }}>
                  Waiting for rep data…
                </p>
              )}
            </div>
          </BentoCard>
        </div>
      </div>
      </div>
    </div>
  );
}