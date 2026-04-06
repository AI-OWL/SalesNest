'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  BookOpen,
  Loader2,
  RefreshCw,
  Sparkles,
  UserPlus,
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

function StatCard({
  label,
  value,
  sub,
  className,
}: {
  label: string;
  value: string;
  sub?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-xl border border-border bg-card/80 p-4 shadow-sm',
        className,
      )}
    >
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-2 text-3xl font-semibold tabular-nums text-foreground">
        {value}
      </p>
      {sub ? (
        <p className="mt-1 text-xs text-muted-foreground">{sub}</p>
      ) : null}
    </div>
  );
}

function CompletionRing({ pct }: { pct: number }) {
  const p = Math.min(100, Math.max(0, pct));
  const r = 18;
  const c = 2 * Math.PI * r;
  const off = c - (p / 100) * c;
  return (
    <svg width="48" height="48" viewBox="0 0 48 48" className="shrink-0">
      <circle
        cx="24"
        cy="24"
        r={r}
        fill="none"
        className="stroke-muted"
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

export default function HatchOwnerDashboardPage() {
  const {
    enhancedDashboard,
    checklist,
    initialized,
    fetchEnhancedDashboard,
    fetchChecklist,
  } = useHatchAdminStore();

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
    <div className="space-y-10">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Owner dashboard
        </h1>
        <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
          Enrollment, completion, and AI coaching signals for your Hatch program.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Total enrolled"
          value={String(team?.total_enrolled ?? 0)}
          sub="Active sales reps in Hatch"
        />
        <div className="rounded-xl border border-border bg-card/80 p-4 shadow-sm flex items-center gap-4">
          <CompletionRing pct={team?.avg_progress_percent ?? 0} />
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Avg completion
            </p>
            <p className="text-3xl font-semibold tabular-nums">
              {Math.round(team?.avg_progress_percent ?? 0)}%
            </p>
            <p className="text-xs text-muted-foreground">Team-wide</p>
          </div>
        </div>
        <StatCard
          label="Modules published"
          value={String(course?.module_count ?? 0)}
          sub={course?.title ? course.title : 'Primary course'}
        />
        <StatCard
          label="Avg score"
          value={`${avgScore}%`}
          sub="Across scored modules"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 rounded-xl border border-border bg-card/60 p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="text-lg font-semibold text-foreground">Team activity</h2>
            <Button variant="ghost" size="sm" asChild className="text-xs gap-1">
              <Link href="/hatch/team-progress">
                View all
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
          {loadingProgress ? (
            <div className="flex justify-center py-12 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : activity.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">
              No rep activity yet. Invite your team to start training.
            </p>
          ) : (
            <ul className="space-y-3">
              {activity.map((r) => {
                const initials = (r.full_name || r.email || '?')
                  .split(/\s+/)
                  .map((s) => s[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase();
                const score = r.avg_score ?? 0;
                const passed = score >= 60;
                return (
                  <li
                    key={r.user_id}
                    className="flex items-center gap-3 rounded-lg border border-border/60 bg-background/50 px-3 py-2.5"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                      {initials}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-foreground truncate">
                        <span className="font-medium">{r.full_name || r.email}</span>
                        <span className="text-muted-foreground">
                          {' '}
                          — {r.completed_modules}/{r.total_modules} modules ·{' '}
                          {Math.round(r.progress_percent)}% complete
                        </span>
                      </p>
                      {r.last_active_at ? (
                        <p className="text-[11px] text-muted-foreground">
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
                        'text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0',
                        passed
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-destructive/10 text-destructive',
                      )}
                    >
                      {Math.round(score)}%
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-border bg-card/60 p-5 space-y-3">
          <h2 className="text-lg font-semibold text-foreground">Quick actions</h2>
          <div className="flex flex-col gap-2">
            <Button variant="outline" size="sm" className="justify-start gap-2" asChild>
              <Link href="/hatch/admin/course/create">
                <BookOpen className="h-4 w-4" />
                Create module
              </Link>
            </Button>
            <Button variant="outline" size="sm" className="justify-start gap-2" asChild>
              <Link href="/hatch/setup/invite">
                <UserPlus className="h-4 w-4" />
                Invite rep
              </Link>
            </Button>
            <Button variant="outline" size="sm" className="justify-start gap-2" asChild>
              <Link href="/hatch/team-progress">
                <Users className="h-4 w-4" />
                Team progress
              </Link>
            </Button>
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-border bg-card/60 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            AI coaching insights
          </h2>
          <Button
            variant="outline"
            size="sm"
            className="gap-2"
            onClick={loadInsights}
            disabled={loadingInsights}
          >
            <RefreshCw className={cn('h-4 w-4', loadingInsights && 'animate-spin')} />
            Refresh
          </Button>
        </div>
        {loadingInsights && insights.length === 0 ? (
          <div className="flex justify-center py-10 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : insights.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Insights appear as reps complete modules and assessments.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {insights.map((ins, i) => (
              <motion.div
                key={`${ins.headline}-${i}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                className="rounded-lg border border-border bg-background/60 p-4 space-y-2"
              >
                <p className="text-xs font-semibold uppercase text-muted-foreground">
                  {ins.type}
                </p>
                <p className="font-medium text-foreground">{ins.headline}</p>
                <p className="text-sm text-muted-foreground">{ins.explanation}</p>
                {ins.suggested_action ? (
                  <p className="text-sm text-primary font-medium">{ins.suggested_action}</p>
                ) : null}
              </motion.div>
            ))}
          </div>
        )}
      </section>

      {showChecklist ? (
        <section className="rounded-xl border border-dashed border-border bg-muted/20 p-5">
          <h2 className="text-lg font-semibold text-foreground mb-3">Setup checklist</h2>
          <ul className="space-y-2">
            {incompleteSteps.map((step) => (
              <li key={step.key}>
                <Link
                  href={step.route}
                  className="text-sm text-primary hover:underline flex items-center gap-2"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-muted text-xs font-medium">
                    {step.order}
                  </span>
                  {step.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
