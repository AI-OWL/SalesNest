'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  BookOpen,
  GraduationCap,
  Loader2,
  Percent,
  RefreshCw,
  Sparkles,
  Target,
  Users,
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
import type { LucideIcon } from 'lucide-react';

function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  delay = 0,
  children,
}: {
  label: string;
  value: string;
  sub?: string;
  icon: LucideIcon;
  delay?: number;
  children?: ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        'group relative overflow-hidden rounded-2xl border border-border/70 bg-card p-5 shadow-sm',
        'transition-shadow duration-200 hover:shadow-md hover:border-border'
      )}
    >
      <div
        className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-primary/[0.06] blur-2xl transition-opacity group-hover:opacity-100 opacity-70"
        aria-hidden
      />
      <div className="relative flex items-start gap-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Icon className="h-5 w-5" strokeWidth={2} />
        </div>
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            {label}
          </p>
          <div className="mt-2 flex items-center gap-3">
            {children}
            <div className="min-w-0">
              <p className="text-3xl font-bold tabular-nums tracking-tight text-foreground">{value}</p>
              {sub ? (
                <p className="mt-1 line-clamp-2 text-xs leading-snug text-muted-foreground">{sub}</p>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function CompletionRing({ pct }: { pct: number }) {
  const p = Math.min(100, Math.max(0, pct));
  const r = 18;
  const c = 2 * Math.PI * r;
  const off = c - (p / 100) * c;
  return (
    <svg width="40" height="40" viewBox="0 0 48 48" className="shrink-0 -ml-1">
      <circle
        cx="24"
        cy="24"
        r={r}
        fill="none"
        className="stroke-muted-foreground/20"
        strokeWidth="4"
      />
      <circle
        cx="24"
        cy="24"
        r={r}
        fill="none"
        className="stroke-primary"
        strokeWidth="4"
        strokeDasharray={c}
        strokeDashoffset={off}
        strokeLinecap="round"
        transform="rotate(-90 24 24)"
      />
    </svg>
  );
}

function insightAccentClass(type: string) {
  const u = type.toUpperCase();
  if (u.includes('WARN')) return 'border-l-warning';
  if (u.includes('CRITICAL') || u.includes('RISK') || u.includes('ERROR') || u.includes('URGENT'))
    return 'border-l-destructive';
  if (u.includes('INFO')) return 'border-l-accent';
  if (u.includes('SUCCESS') || u.includes('POSITIVE')) return 'border-l-success';
  return 'border-l-primary';
}

const sectionTitle = 'text-lg font-semibold tracking-tight text-foreground';

export default function HatchOwnerDashboardPage() {
  const { enhancedDashboard, checklist, initialized, fetchEnhancedDashboard, fetchChecklist } =
    useHatchAdminStore();

  const [reps, setReps] = useState<HatchRepProgressRow[]>([]);
  const [insights, setInsights] = useState<
    {
      type: string;
      headline: string;
      explanation: string;
      suggested_action?: string | null;
    }[]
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
    if (!initialized) {
      fetchEnhancedDashboard();
    }
    fetchChecklist();
    loadProgress();
    loadInsights();
  }, [initialized, fetchEnhancedDashboard, fetchChecklist, loadProgress, loadInsights]);

  const team = enhancedDashboard?.team_stats;
  const course = enhancedDashboard?.course_summary;

  const avgScore = useMemo(() => {
    if (!reps.length) return 0;
    const sum = reps.reduce((a, r) => a + (r.avg_score ?? 0), 0);
    return Math.round(sum / reps.length);
  }, [reps]);

  const activity = useMemo(() => {
    return [...reps]
      .sort((a, b) => {
        const ta = a.last_active_at ? new Date(a.last_active_at).getTime() : 0;
        const tb = b.last_active_at ? new Date(b.last_active_at).getTime() : 0;
        return tb - ta;
      })
      .slice(0, 6);
  }, [reps]);

  const incompleteSteps = checklist?.items.filter((i) => !i.completed) ?? [];
  const showChecklist = incompleteSteps.length > 0;

  return (
    <div className="space-y-10 pb-12">
      {/* Hero */}
      <motion.header
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="relative overflow-hidden rounded-2xl border border-border/60 bg-gradient-to-br from-card via-card to-muted/30 px-6 py-8 sm:px-8 sm:py-10"
      >
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_100%_0%,hsl(var(--primary)/0.08),transparent)]"
          aria-hidden
        />
        <div className="relative flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary">
              <GraduationCap className="h-4 w-4" />
              Hatch program
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">Overview</h1>
            <p className="max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
              Enrollment, completion, and AI coaching signals—everything you need to run onboarding in
              one place.
            </p>
          </div>
          <Button variant="outline" size="sm" className="shrink-0 gap-2 border-border/80 shadow-sm" asChild>
            <Link href="/hatch/team-progress">
              Team progress
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      </motion.header>

      {/* KPI row */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total enrolled"
          value={String(team?.total_enrolled ?? 0)}
          sub="Active reps in Hatch"
          icon={Users}
          delay={0.05}
        />
        <StatCard
          label="Avg completion"
          value={`${Math.round(team?.avg_progress_percent ?? 0)}%`}
          sub="Team-wide progress"
          icon={Target}
          delay={0.1}
        >
          <CompletionRing pct={team?.avg_progress_percent ?? 0} />
        </StatCard>
        <StatCard
          label="Modules published"
          value={String(course?.module_count ?? 0)}
          sub={course?.title ? course.title : 'Primary course'}
          icon={BookOpen}
          delay={0.15}
        />
        <StatCard
          label="Avg score"
          value={`${avgScore}%`}
          sub="Across scored modules"
          icon={Percent}
          delay={0.2}
        />
      </section>

      {/* Team activity */}
      <section className="rounded-2xl border border-border/60 bg-card/40 p-1 shadow-sm backdrop-blur-sm dark:bg-card/25">
        <div className="flex items-center justify-between gap-3 border-b border-border/50 px-5 py-4">
          <h2 className={sectionTitle}>Team activity</h2>
          <Button variant="ghost" size="sm" asChild className="h-9 gap-1.5 text-xs text-muted-foreground">
            <Link href="/hatch/team-progress">
              View all
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
        <div className="px-2 pb-2 pt-1">
          {loadingProgress ? (
            <div className="flex justify-center py-14 text-muted-foreground">
              <Loader2 className="h-7 w-7 animate-spin opacity-60" />
            </div>
          ) : activity.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-muted/80 text-muted-foreground">
                <Users className="h-6 w-6 opacity-70" />
              </div>
              <p className="text-sm font-medium text-foreground">No activity yet</p>
              <p className="max-w-sm text-xs text-muted-foreground">
                When reps train, their progress and last active times show up here.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border/50">
              {activity.map((r, idx) => {
                const initials = (r.full_name || r.email || '?')
                  .split(/\s+/)
                  .map((s) => s[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase();
                const score = r.avg_score ?? 0;
                const passed = score >= 60;
                return (
                  <motion.li
                    key={r.user_id}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.04, duration: 0.25 }}
                    className="flex items-center gap-3 px-3 py-3.5 transition-colors hover:bg-muted/40 rounded-xl"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/12 text-xs font-bold text-primary ring-2 ring-background">
                      {initials}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-foreground">
                        <span className="font-semibold">{r.full_name || r.email}</span>
                        <span className="font-normal text-muted-foreground">
                          {' '}
                          · {r.completed_modules}/{r.total_modules} modules ·{' '}
                          {Math.round(r.progress_percent)}%
                        </span>
                      </p>
                      {r.last_active_at ? (
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          Last active{' '}
                          {new Date(r.last_active_at).toLocaleString(undefined, {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </p>
                      ) : null}
                    </div>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums',
                        passed
                          ? 'bg-success/15 text-success'
                          : 'bg-warning/15 text-warning'
                      )}
                    >
                      {Math.round(score)}%
                    </span>
                  </motion.li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* AI insights */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className={cn(sectionTitle, 'flex items-center gap-2.5')}>
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Sparkles className="h-4 w-4" />
            </span>
            AI coaching insights
          </h2>
          <Button
            variant="outline"
            size="sm"
            className="h-9 gap-2 border-border/80 text-xs shadow-sm"
            onClick={loadInsights}
            disabled={loadingInsights}
          >
            <RefreshCw className={cn('h-3.5 w-3.5', loadingInsights && 'animate-spin')} />
            Refresh
          </Button>
        </div>
        {loadingInsights && insights.length === 0 ? (
          <div className="flex justify-center rounded-2xl border border-dashed border-border/60 py-16 text-muted-foreground">
            <Loader2 className="h-7 w-7 animate-spin opacity-60" />
          </div>
        ) : insights.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border/60 bg-muted/20 px-6 py-12 text-center">
            <p className="text-sm text-muted-foreground">
              Insights appear as reps complete modules and assessments.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {insights.map((ins, i) => (
              <motion.div
                key={`${ins.headline}-${i}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06, duration: 0.3 }}
                className={cn(
                  'rounded-xl border border-border/50 border-l-4 bg-card p-5 shadow-sm',
                  'transition-shadow hover:shadow-md',
                  insightAccentClass(ins.type)
                )}
              >
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  {ins.type}
                </p>
                <p className="mt-2 font-semibold leading-snug text-foreground">{ins.headline}</p>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{ins.explanation}</p>
                {ins.suggested_action ? (
                  <p className="mt-3 text-sm font-medium text-primary">{ins.suggested_action}</p>
                ) : null}
              </motion.div>
            ))}
          </div>
        )}
      </section>

      {showChecklist ? (
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="rounded-2xl border border-primary/20 bg-primary/[0.04] p-6 dark:bg-primary/[0.07]"
        >
          <h2 className={sectionTitle}>Finish setup</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Complete these steps to get the most out of Hatch.
          </p>
          <ul className="mt-5 space-y-2">
            {incompleteSteps.map((step) => (
              <li key={step.key}>
                <Link
                  href={step.route}
                  className="group flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-background/60 dark:hover:bg-background/10"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary transition-transform group-hover:scale-105">
                    {step.order}
                  </span>
                  <span className="text-sm font-medium text-foreground group-hover:text-primary">
                    {step.label}
                  </span>
                  <ArrowUpRight className="ml-auto h-4 w-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                </Link>
              </li>
            ))}
          </ul>
        </motion.section>
      ) : null}
    </div>
  );
}
