'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  BarChart3,
  BookOpen,
  GraduationCap,
  Loader2,
  Percent,
  RefreshCw,
  Star,
  Target,
  UserPlus,
  Users,
  TrendingUp,
  Zap,
  Activity,
  type LucideIcon,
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

function insightSemantic(type: string): 'warning' | 'accent' | 'success' | 'primary' {
  const u = type.toUpperCase();
  if (u.includes('WARN') || u.includes('CRITICAL') || u.includes('RISK') || u.includes('ERROR') || u.includes('URGENT')) return 'warning';
  if (u.includes('INFO')) return 'accent';
  if (u.includes('SUCCESS') || u.includes('POSITIVE')) return 'success';
  return 'primary';
}

const INSIGHT_DOT: Record<ReturnType<typeof insightSemantic>, string> = {
  warning: 'bg-warning',
  accent: 'bg-accent',
  success: 'bg-success',
  primary: 'bg-primary',
};
const INSIGHT_TYPE_TEXT: Record<ReturnType<typeof insightSemantic>, string> = {
  warning: 'text-warning',
  accent: 'text-accent',
  success: 'text-success',
  primary: 'text-primary',
};

function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  trend,
  delay = 0,
  children,
  colorClass,
  bgClass,
  borderClass,
}: {
  label: string;
  value: string;
  sub?: string;
  icon: LucideIcon;
  trend?: string;
  delay?: number;
  children?: ReactNode;
  colorClass: string;
  bgClass: string;
  borderClass: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        'relative flex flex-col gap-4 rounded-2xl border p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md overflow-hidden',
        bgClass, borderClass
      )}
    >
      {/* decorative circle top-right */}
      <div
        className={cn(
          'pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full opacity-20',
          bgClass
            .replace('/[0.06]', '/40')
            .replace('/[0.07]', '/40')
            .replace('/[0.08]', '/40')
            .replace('/[0.14]', '/40')
        )}
        aria-hidden
      />
      <div className="flex items-center justify-between">
        <div
          className={cn(
            'flex h-11 w-11 items-center justify-center rounded-xl',
            bgClass
              .replace('/[0.06]', '/15')
              .replace('/[0.07]', '/15')
              .replace('/[0.08]', '/15')
              .replace('/[0.14]', '/22'),
            colorClass
          )}
        >
          <Icon className="h-5 w-5" strokeWidth={2} />
        </div>
        {trend && (
          <span className="flex items-center gap-1 rounded-full bg-success/10 px-2.5 py-1 text-[11px] font-semibold text-success">
            <TrendingUp className="h-3 w-3" />
            {trend}
          </span>
        )}
      </div>
      <div className="flex items-end gap-3">
        {children}
        <div className="min-w-0 flex-1">
          <p className={cn('text-[11px] font-bold uppercase tracking-widest mb-1', colorClass)}>{label}</p>
          <p className="text-3xl font-bold tabular-nums tracking-tight text-foreground leading-none">{value}</p>
          {sub && <p className="mt-1.5 text-xs text-muted-foreground leading-snug">{sub}</p>}
        </div>
      </div>
    </motion.div>
  );
}

function CompletionRing({ pct }: { pct: number }) {
  const p = Math.min(100, Math.max(0, pct));
  const r = 16;
  const c = 2 * Math.PI * r;
  const off = c - (p / 100) * c;
  return (
    <svg width="36" height="36" viewBox="0 0 44 44" className="shrink-0">
      <circle cx="22" cy="22" r={r} fill="none" className="stroke-accent/20" strokeWidth="3.5" />
      <circle cx="22" cy="22" r={r} fill="none" className="stroke-accent" strokeWidth="3.5"
        strokeDasharray={c} strokeDashoffset={off} strokeLinecap="round" transform="rotate(-90 22 22)" />
    </svg>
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
  const course = enhancedDashboard?.course_summary;
  const avgScore = useMemo(() => {
    if (!reps.length) return 0;
    return Math.round(reps.reduce((a, r) => a + (r.avg_score ?? 0), 0) / reps.length);
  }, [reps]);
  const activity = useMemo(() =>
    [...reps].sort((a, b) => {
      const ta = a.last_active_at ? new Date(a.last_active_at).getTime() : 0;
      const tb = b.last_active_at ? new Date(b.last_active_at).getTime() : 0;
      return tb - ta;
    }).slice(0, 6),
  [reps]);

  const incompleteSteps = checklist?.items.filter((i) => !i.completed) ?? [];
  const scrollToAiInsights = () => document.getElementById('hatch-ai-insights')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="flex flex-col gap-6 pb-16">

      {/* ── Hero ── */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="relative overflow-hidden rounded-2xl border border-primary-foreground/15 bg-primary px-8 py-10 sm:px-10"
      >
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-primary-foreground/[0.14] via-transparent to-transparent"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_85%_55%_at_80%_-15%,hsl(var(--primary-foreground)/0.22),transparent)]"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_45%_55%_at_0%_100%,hsl(var(--primary-foreground)/0.12),transparent)]"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage: 'radial-gradient(circle, hsl(var(--primary-foreground)) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
          aria-hidden
        />

        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.15em] text-primary-foreground/90">
              <GraduationCap className="h-3.5 w-3.5" />
              Hatch program
            </p>
            <h1 className="text-3xl font-extrabold tracking-tight text-primary-foreground sm:text-4xl">
              Owner dashboard
            </h1>
            <p className="max-w-md text-sm text-primary-foreground/70">
              Enrollment, completion, and AI coaching signals for your Hatch program.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              size="sm"
              className="gap-2 bg-primary-foreground text-primary shadow-lg shadow-primary-foreground/25 hover:bg-primary-foreground/90"
              onClick={scrollToAiInsights}
            >
              <Zap className="h-3.5 w-3.5" />
              AI insights
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="gap-2 border-primary-foreground/25 bg-primary-foreground/10 text-primary-foreground backdrop-blur-sm hover:bg-primary-foreground/20"
              asChild
            >
              <Link href={paths.ownerAnalytics}>
                Practice analytics
                <Activity className="h-3.5 w-3.5" />
              </Link>
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="gap-2 border-primary-foreground/25 bg-primary-foreground/10 text-primary-foreground backdrop-blur-sm hover:bg-primary-foreground/20"
              asChild
            >
              <Link href={paths.teamProgress}>
                Team progress
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </motion.div>

      {/* ── Stat cards ── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total enrolled" value={String(team?.total_enrolled ?? 0)}
          sub="Active reps in Hatch" icon={Users} delay={0.05}
          colorClass="text-primary" bgClass="bg-primary/[0.07]" borderClass="border-primary/15"
        />
        <StatCard
          label="Avg completion" value={`${Math.round(team?.avg_progress_percent ?? 0)}%`}
          sub="Team-wide progress" icon={Target} delay={0.1}
          colorClass="text-accent" bgClass="bg-accent/[0.07]" borderClass="border-accent/15"
        >
          <CompletionRing pct={team?.avg_progress_percent ?? 0} />
        </StatCard>
        <StatCard
          label="Modules published" value={String(course?.module_count ?? 0)}
          sub={course?.title ?? 'Primary course'} icon={BookOpen} delay={0.15}
          colorClass="text-success" bgClass="bg-success/[0.07]" borderClass="border-success/15"
        />
        <StatCard
          label="Avg score"
          value={`${avgScore}%`}
          sub="Across scored modules"
          icon={Percent}
          delay={0.2}
          colorClass="text-warning"
          bgClass="bg-warning/[0.14]"
          borderClass="border-warning/35"
        />
      </div>

      {/* ── Quick actions ── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {([
          { href: paths.ownerAnalytics, icon: Activity, title: 'Practice analytics', sub: 'Voice stats, DNA intel, rep compare', color: 'text-primary', bg: 'bg-primary/[0.06]', border: 'border-primary/15', iconBg: 'bg-primary/10' },
          { href: paths.courseCreate, icon: BookOpen, title: 'Create module', sub: 'Build a new training module', color: 'text-accent', bg: 'bg-accent/[0.06]', border: 'border-accent/15', iconBg: 'bg-accent/10' },
          { href: paths.invite, icon: UserPlus, title: 'Invite rep', sub: 'Add teammates to the program', color: 'text-success', bg: 'bg-success/[0.06]', border: 'border-success/15', iconBg: 'bg-success/10' },
          { href: paths.teamProgress, icon: BarChart3, title: 'Team progress', sub: 'View completion and scores', color: 'text-warning', bg: 'bg-warning/[0.08]', border: 'border-warning/25', iconBg: 'bg-warning/15' },
        ] as const).map(({ href, icon: Icon, title, sub, color, bg, border, iconBg }) => (
          <Link
            key={href} href={href}
            className={cn(
              'group flex items-center gap-4 rounded-2xl border p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md',
              bg, border
            )}
          >
            <div className={cn('flex h-12 w-12 shrink-0 items-center justify-center rounded-xl', iconBg, color)}>
              <Icon className="h-5 w-5" strokeWidth={2} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-foreground text-[15px]">{title}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
            </div>
            <ArrowUpRight className={cn('h-4 w-4 shrink-0 opacity-0 transition-opacity group-hover:opacity-100', color)} />
          </Link>
        ))}
      </div>

      {/* ── Team activity + AI insights ── */}
      <div className="flex flex-col gap-4 xl:flex-row xl:items-stretch">

        {/* Team activity */}
        <div className="min-w-0 flex-1 overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm">
          <div className="flex items-center justify-between border-b border-border/50 px-5 py-4">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Users className="h-4 w-4" />
              </div>
              <h2 className="font-semibold text-foreground">Team activity</h2>
            </div>
            <Link href={paths.teamProgress} className="flex items-center gap-1 text-xs font-semibold text-primary hover:opacity-80 transition-opacity">
              View all <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="px-2 pb-2 pt-1">
            {loadingProgress ? (
              <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground/50" /></div>
            ) : activity.length === 0 ? (
              <div className="flex flex-col items-center gap-4 py-14 px-6 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                  <Users className="h-7 w-7 opacity-60" />
                </div>
                <div>
                  <p className="font-semibold text-foreground">No rep activity yet</p>
                  <p className="mt-1 text-xs text-muted-foreground max-w-[260px]">When reps train, their progress and last active times show up here.</p>
                </div>
                <Button asChild>
                  <Link href={paths.invite}>
                    <UserPlus className="h-4 w-4 mr-2" />
                    Invite your first rep
                  </Link>
                </Button>
              </div>
            ) : (
              <ul className="divide-y divide-border/40">
                {activity.map((r, idx) => {
                  const initials = (r.full_name || r.email || '?').split(/\s+/).map((s) => s[0]).join('').slice(0, 2).toUpperCase();
                  const score = r.avg_score ?? 0;
                  const passed = score >= 60;
                  return (
                    <motion.li key={r.user_id} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: idx * 0.04 }}
                      className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-muted/40 transition-colors">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">{initials}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-foreground">{r.full_name || r.email}</p>
                        <p className="text-[11px] text-muted-foreground">{r.completed_modules}/{r.total_modules} modules · {Math.round(r.progress_percent)}% complete</p>
                      </div>
                      <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums', passed ? 'bg-success/12 text-success' : 'bg-warning/12 text-warning')}>
                        {Math.round(score)}%
                      </span>
                    </motion.li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* AI insights */}
        <aside id="hatch-ai-insights" className="w-full shrink-0 overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm xl:w-[360px]">
          <div className="flex items-center gap-2 border-b border-border/50 px-4 py-4">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Star className="h-4 w-4" strokeWidth={1.5} fill="currentColor" fillOpacity={0.3} />
            </div>
            <h2 className="flex-1 font-semibold text-foreground">AI coaching insights</h2>
            <span className="rounded-full bg-primary/12 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">AI</span>
            <button type="button" onClick={loadInsights} disabled={loadingInsights}
              className="ml-1 flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-primary transition-colors disabled:opacity-40">
              <RefreshCw className={cn('h-3.5 w-3.5', loadingInsights && 'animate-spin')} />
              Refresh
            </button>
          </div>
          <div className="px-4 pb-4 pt-2">
            {loadingInsights && insights.length === 0 ? (
              <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground/50" /></div>
            ) : insights.length === 0 ? (
              <p className="py-10 text-center text-xs text-muted-foreground">Insights appear as reps complete modules and assessments.</p>
            ) : (
              <ul className="divide-y divide-border/40">
                {insights.map((ins, i) => {
                  const sem = insightSemantic(ins.type);
                  return (
                    <li key={`${ins.headline}-${i}`} className="py-4 first:pt-3">
                      <div className="flex gap-3">
                        <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', INSIGHT_DOT[sem])} />
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <p className={cn('text-[10px] font-bold uppercase tracking-widest', INSIGHT_TYPE_TEXT[sem])}>{ins.type}</p>
                          <p className="text-sm font-semibold text-foreground leading-snug">{ins.headline}</p>
                          <p className="text-xs text-muted-foreground leading-relaxed">{ins.explanation}</p>
                          {ins.suggested_action && <p className="text-xs font-medium text-primary">{ins.suggested_action}</p>}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>
      </div>

      {/* ── Finish setup ── */}
      {incompleteSteps.length > 0 && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}
          className="rounded-2xl border border-primary/20 bg-primary/[0.03] p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Zap className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-semibold text-foreground">Finish setup</h2>
              <p className="text-xs text-muted-foreground">Complete these steps to get the most out of Hatch.</p>
            </div>
          </div>
          <ul className="space-y-2">
            {incompleteSteps.map((step) => (
              <li key={step.key}>
                <Link href={step.route}
                  className="group flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-background/60">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/12 text-xs font-bold text-primary">{step.order}</span>
                  <span className="flex-1 text-sm font-medium text-foreground group-hover:text-primary transition-colors">{step.label}</span>
                  <ArrowUpRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                </Link>
              </li>
            ))}
          </ul>
        </motion.div>
      )}

    </div>
  );
}