'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Flame,
  History,
  LayoutDashboard,
  Lightbulb,
  Sparkles,
  Trophy,
  Zap,
  Play,
  ChevronRight,
  Brain,
} from 'lucide-react';
import { getProgress, type ModuleSummary, type ProgressOverview } from '@/features/hatch-learning/api';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { cn } from '@/lib/utils';
import { HatchLearnHomeSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { api } from '@/lib/api/authFetch';
import { useAuthStore } from '@/store/authStore';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import {
  HATCH_RECENT_ROW,
  LB_CARD_OUTER,
  LB_METRIC_CELL,
  LB_TABLE_SHELL,
} from '@/lib/hatchLearnDashboardChrome';

interface FlashLearningResponse {
  headline: string;
  coaching_points: { module: string; point: string }[];
  next_module: string;
}

interface CoachingNudge {
  message: string;
  action_label: string;
  action_href: string;
}

function relativeTime(iso: string | null | undefined): string {
  if (!iso) return 'Recently';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return 'Recently';
  const sec = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (sec < 60) return 'Just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 14) return `${d}d ago`;
  const w = Math.floor(d / 7);
  return `${w}w ago`;
}

function greetingPrefix(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function findModuleByLabel(modules: ModuleSummary[], label: string): ModuleSummary | undefined {
  const t = label.trim().toLowerCase();
  if (!t) return undefined;
  return modules.find(
    (m) =>
      m.title.toLowerCase() === t ||
      t.includes(m.title.toLowerCase()) ||
      m.title.toLowerCase().includes(t),
  );
}

const CP_ACCENTS = ['#22c55e', '#3b82f6', '#f59e0b', '#e53935'] as const;

function recentActivityBlockPct(m: ModuleSummary): number {
  const completed = Number((m as ModuleSummary & { blocks_completed?: unknown }).blocks_completed ?? 0);
  const extended = m as ModuleSummary & { total_blocks?: number };
  const totalRaw = extended.blocks_total ?? extended.total_blocks;
  const total = Number(totalRaw ?? 0);
  if (!Number.isFinite(completed) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.min(100, Math.max(0, (100 * completed) / total));
}

function normalizeStatus(raw: string | undefined): 'completed' | 'in_progress' | 'not_started' {
  const s = (raw || '').toLowerCase().replace(/-/g, '_');
  if (s === 'completed') return 'completed';
  if (s === 'in_progress') return 'in_progress';
  return 'not_started';
}

// ─── Flash Learning ───────────────────────────────────────────────────────────
function FlashLearningCard({ courseModules }: { courseModules: ModuleSummary[] }) {
  const role = useAuthStore((s) => s.role);
  const sorted = useMemo(() => [...courseModules].sort((a, b) => a.order_index - b.order_index), [courseModules]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<FlashLearningResponse | null>(null);

  const chips = ['Price objections', 'Cold call opener', 'Closing a deal'] as const;

  const onPrep = async () => {
    const q = query.trim();
    if (!q) { setError('Describe your situation first.'); return; }
    setLoading(true); setError(null); setResult(null);
    const res = await api.post<FlashLearningResponse>('/api/hatch/flash-learning', { query: q });
    setLoading(false);
    if (res.error || !res.data) { setError(res.error || 'Something went wrong.'); return; }
    setResult(res.data);
  };

  const nextModuleHref = useMemo(() => {
    if (!result?.next_module?.trim()) return '/hatch/learn/training';
    const m = findModuleByLabel(sorted, result.next_module);
    return m ? `/hatch/learn/modules/${m.id}` : '/hatch/learn/training';
  }, [result?.next_module, sorted]);

  if (role !== 'salesrep') return null;

  return (
    <div className={LB_TABLE_SHELL}>
      <div className="border-b border-border bg-card px-5 py-4 dark:border-white/10 dark:bg-transparent sm:px-6 sm:py-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 ring-1 ring-primary/25">
            <Zap className="h-5 w-5 text-primary" aria-hidden />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground dark:text-zinc-400">Flash learning</p>
            <h2 className="mt-0.5 text-lg font-bold tracking-tight text-foreground dark:text-zinc-100">Prep for your next call</h2>
            <p className="text-sm text-muted-foreground dark:text-zinc-500">Instant coaching from your training</p>
          </div>
        </div>
      </div>
      <div className="space-y-4 p-5 sm:p-6">
        <Textarea
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="e.g. I have a call with a CFO in 10 min who's skeptical about ROI..."
          className="min-h-[90px] rounded-xl border-border bg-background text-foreground placeholder:text-muted-foreground"
          disabled={loading}
        />

        <div className="flex flex-wrap items-center gap-2">
          {chips.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setQuery(c)}
              className="rounded-full border border-border bg-muted/70 px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              {c}
            </button>
          ))}
          <Button
            type="button"
            onClick={onPrep}
            disabled={loading}
            className="ml-auto rounded-xl px-5 shadow-btn-3d"
          >
            {loading ? (
              <span className="sn-sk-circle mr-1.5 inline-block h-4 w-4 shrink-0" aria-hidden />
            ) : (
              <>
                <Play className="mr-1.5 h-3.5 w-3.5 fill-current" aria-hidden />
                Prep me
              </>
            )}
          </Button>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {result && (
          <div className="space-y-4 border-t border-border pt-4">
            <p className="font-semibold text-foreground">{result.headline}</p>
            <div className="space-y-2">
              {result.coaching_points.map((cp, i) => {
                const mod = findModuleByLabel(sorted, cp.module);
                const accent = CP_ACCENTS[Math.min(i, CP_ACCENTS.length - 1)];
                return (
                  <div
                    key={i}
                    className={cn(
                      'flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between',
                      LB_METRIC_CELL,
                    )}
                    style={{ borderLeftWidth: 3, borderLeftColor: accent }}
                  >
                    <p className="flex-1 text-sm text-muted-foreground">
                      <span className="font-semibold text-foreground">From {cp.module}: </span>
                      {cp.point}
                    </p>
                    {mod && (
                      <Button asChild variant="outline" size="sm" className="shrink-0 rounded-lg border-border">
                        <Link href={`/hatch/learn/modules/${mod.id}`}>Open module →</Link>
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/35 p-4 dark:border-white/10 dark:bg-black/25 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-primary">Strengthen this skill</p>
                <p className="mt-0.5 font-semibold text-foreground">{result.next_module}</p>
              </div>
              <Button asChild className="rounded-full shadow-md">
                <Link href={nextModuleHref} className="inline-flex items-center gap-2">
                  Start
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function HatchLearnOverviewPage() {
  const role = useAuthStore((s) => s.role);
  const user = useAuthStore((s) => s.user);
  const [progress, setProgress] = useState<ProgressOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nudge, setNudge] = useState<CoachingNudge | null>(null);
  const [nudgeLoading, setNudgeLoading] = useState(false);
  const [lbPreview, setLbPreview] = useState<{ rank: number; total: number } | null>(null);
  const [lbMe, setLbMe] = useState<{ xp: number; streak: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true); setError(null);
      const res = await getProgress();
      if (cancelled) return;
      if (res.status === 404 || (res.error && res.error.includes('No active enrollment'))) {
        setProgress(null); setError(null);
      } else if (res.error) {
        setError(res.error); setProgress(null);
      } else {
        setProgress(res.data);
      }
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (role !== 'salesrep' || !progress?.total_modules) return;
    let cancelled = false;
    (async () => {
      setNudgeLoading(true);
      const res = await api.get<CoachingNudge>('/api/hatch/coaching-nudge');
      if (cancelled) return;
      if (res.data && !res.error) setNudge(res.data);
      setNudgeLoading(false);
    })();
    return () => { cancelled = true; };
  }, [role, progress?.total_modules]);

  useEffect(() => {
    if (!progress?.total_modules || role !== 'salesrep') { setLbPreview(null); setLbMe(null); return; }
    let cancelled = false;
    (async () => {
      const res = await api.get<{ user_id: string; rank: number; hatch_xp: number; streak: number }[]>('/api/hatch/leaderboard');
      if (cancelled || !res.data || res.error) { setLbPreview(null); setLbMe(null); return; }
      const uid = user?.id;
      const me = uid ? res.data.find((r) => r.user_id === uid) : undefined;
      if (me) { setLbPreview({ rank: me.rank, total: res.data.length }); setLbMe({ xp: me.hatch_xp, streak: me.streak }); }
      else { setLbPreview(null); setLbMe(null); }
    })();
    return () => { cancelled = true; };
  }, [progress?.total_modules, role, user?.id]);

  const firstName = useMemo(() => {
    const raw = (user?.user_metadata?.full_name as string | undefined) || (user?.user_metadata?.name as string | undefined) || user?.email?.split('@')[0] || 'there';
    return raw.trim().split(/\s+/)[0] || 'there';
  }, [user]);

  const sortedModules = useMemo(() => [...(progress?.modules ?? [])].sort((a, b) => a.order_index - b.order_index), [progress?.modules]);
  const nextModule = useMemo(() => sortedModules.find((m) => m.progress_status !== 'completed'), [sortedModules]);
  const allComplete = useMemo(() => Boolean(progress?.total_modules && progress.completed_modules >= progress.total_modules), [progress]);

  const recentModules = useMemo(() => {
    const mods = [...(progress?.modules ?? [])];
    return mods
      .map((m) => ({ m, ts: m.last_touched_at ? new Date(m.last_touched_at).getTime() : 0 }))
      .sort((a, b) => b.ts - a.ts)
      .slice(0, 3)
      .map((x) => x.m);
  }, [progress?.modules]);

  const pct = progress ? Math.round(progress.progress_percent) : 0;
  const hasCourse = Boolean(progress && progress.total_modules > 0);
  const estXp = progress ? progress.completed_modules * 100 : 0;
  const displayXp = lbMe?.xp ?? estXp;
  const displayStreak = lbMe?.streak ?? 0;

  const coachingNudgeTips = useMemo(() => {
    const lines: string[] = [];
    if (lbPreview) {
      lines.push(
        `You're #${lbPreview.rank} of ${lbPreview.total} on the Hatch leaderboard — modules and quizzes move your spot.`,
      );
    } else {
      lines.push('Finish modules to join the leaderboard and see how you stack up with peers.');
    }
    if (displayStreak >= 2) {
      lines.push(`${displayStreak}-day streak — short sessions today keep it alive.`);
    } else if (displayStreak === 0) {
      lines.push('Open any module today to start or rebuild your practice streak.');
    } else {
      lines.push('Pick one lesson block and complete it — small wins compound.');
    }
    lines.push('Voice capstone and the full map live under My training when your admin assigns the course.');
    return lines.slice(0, 4);
  }, [lbPreview, displayStreak]);

  /** Rank 1 = full bar; last place = empty (linear in list position). */
  const lbRankMeter = useMemo(() => {
    if (!lbPreview) return null;
    const n = lbPreview.total;
    const r = lbPreview.rank;
    if (n <= 1) return { pct: 100, blurb: 'Solo rep on this board — keep building XP for when peers join.' };
    const pct = Math.round(((n - r) / (n - 1)) * 100);
    const blurb =
      r === 1
        ? "You're at the top of this Hatch cohort. Defend it with quizzes and module completions."
        : r === n
          ? 'Every rep starts somewhere — finishing the next module is the fastest way to move up.'
          : `You're ahead of ${pct}% of this cohort on the leaderboard — keep stacking wins.`;
    return { pct, blurb };
  }, [lbPreview]);

  if (loading) {
    return (
      <HatchLearnDashboardShell innerClassName="py-6">
        <HatchLearnHomeSkeleton />
      </HatchLearnDashboardShell>
    );
  }

  if (error) {
    return (
      <HatchLearnDashboardShell innerClassName="py-6">
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div>
      </HatchLearnDashboardShell>
    );
  }

  if (!hasCourse) {
    return (
      <HatchLearnDashboardShell innerClassName="space-y-6">
        <div className="rounded-2xl border border-dashed border-border bg-muted/30 p-10 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/25 bg-primary/10">
            <BookOpen className="h-7 w-7 text-primary" aria-hidden />
          </div>
          <p className="text-lg font-semibold text-foreground">No modules assigned yet</p>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">
            Hatch training is assigned by your organization&apos;s owner or admin. When they publish a course and enroll your account, your modules will appear under{' '}
            <strong className="text-foreground">My training</strong>.
          </p>
        </div>
        <Button asChild className="rounded-xl shadow-btn-3d">
          <Link href="/hatch/learn/training">
            <LayoutDashboard className="mr-2 h-4 w-4" aria-hidden />
            My training
          </Link>
        </Button>
      </HatchLearnDashboardShell>
    );
  }

  const welcomeHeading = `${greetingPrefix()}, ${firstName}`;

  return (
    <HatchLearnDashboardShell>
      <div className="mt-2 flex flex-col gap-5 lg:mt-4">
        {/* Leaderboard-style live snapshot — one card: hero + progress + metrics */}
        <div className={LB_CARD_OUTER}>
          <div className="sn-aurora-hero pointer-events-none absolute inset-0 opacity-[0.18] dark:opacity-[0.35]" />
          <div className="sn-panel-dark-only relative bg-gradient-to-br from-slate-100 via-card to-slate-200/50 px-5 py-6 sm:px-8 sm:py-7">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
              <div className="flex min-w-0 flex-1 items-start gap-4">
                <div
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-primary/80 text-white shadow-lg ring-2 ring-primary/20 dark:from-[rgb(var(--sn-brand-red-rgb))] dark:to-[color:var(--sn-red-hover)] dark:ring-white/10"
                  aria-hidden
                >
                  <BookOpen className="h-7 w-7" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="sn-page-title text-foreground dark:text-zinc-100">{welcomeHeading}</h1>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-violet-800 dark:text-violet-200">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden />
                      Hatch training
                    </span>
                  </div>
                  <p className="mt-1 max-w-2xl text-sm font-normal leading-relaxed text-muted-foreground dark:text-zinc-500">
                    {progress!.course_title}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                <div
                  className="flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold tabular-nums"
                  style={{
                    borderColor: 'var(--sn-dash-streak-border)',
                    color: 'var(--sn-dash-streak)',
                    background: 'var(--sn-dash-streak-bg)',
                  }}
                >
                  <Flame className="h-4 w-4 shrink-0" aria-hidden />
                  <span>
                    {displayStreak} {displayStreak === 1 ? 'day' : 'days'}
                  </span>
                </div>
                <div
                  className="flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold tabular-nums"
                  style={{
                    borderColor: 'var(--sn-dash-gold-border)',
                    color: 'var(--sn-dash-text-xp)',
                    background: 'var(--sn-dash-gold-bg)',
                  }}
                >
                  <Zap className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--sn-dash-text-xp)' }} aria-hidden />
                  {displayXp.toLocaleString()} XP
                </div>
                <div className="flex h-9 items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-3.5 text-[13px] font-semibold tabular-nums text-violet-800 dark:text-violet-200">
                  <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  {lbPreview ? `#${lbPreview.rank}` : '—'}
                </div>
              </div>
            </div>

            <div className="mb-5">
              <div className="mb-2 flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-muted-foreground dark:text-zinc-400">
                  Course progress — {progress!.completed_modules} of {progress!.total_modules} modules
                </span>
                <span className="shrink-0 text-xs font-normal tabular-nums text-muted-foreground dark:text-zinc-500">
                  {pct}% complete
                </span>
              </div>
              <ProgressBar value={Math.min(100, Math.max(0, pct))} height={6} color="var(--sn-red)" squareTrack />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:gap-4">
              {[
                {
                  label: 'Modules',
                  value: `${progress!.completed_modules}/${progress!.total_modules}`,
                  sub: 'Course completion',
                  accent: 'text-foreground dark:text-zinc-100',
                  icon: BookOpen,
                },
                {
                  label: 'Streak',
                  value: `${displayStreak}d`,
                  sub: 'Login streak',
                  accent: 'text-orange-600 dark:text-orange-400',
                  icon: Flame,
                },
                {
                  label: 'Hatch XP',
                  value: displayXp.toLocaleString(),
                  sub: 'Modules + quiz points',
                  accent: 'text-orange-600 dark:text-orange-400',
                  icon: Zap,
                },
                {
                  label: 'Rank',
                  value: lbPreview ? `#${lbPreview.rank}` : '—',
                  sub: 'Hatch cohort',
                  accent: 'text-primary',
                  icon: Trophy,
                },
              ].map((cell) => (
                <div key={cell.label} className={LB_METRIC_CELL}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {cell.label}
                    </span>
                    <cell.icon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                  </div>
                  <p className={cn('mt-1 text-2xl font-black tabular-nums tracking-tight', cell.accent)}>{cell.value}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{cell.sub}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

      {/* ── NEXT MODULE CTA ── */}
      {allComplete ? (
        <div className={cn(LB_CARD_OUTER, 'border-l-[3px] border-l-emerald-500')}>
          <div className="sn-panel-dark-only relative bg-gradient-to-br from-slate-100 via-card to-slate-200/50 p-5 sm:p-6">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-700 dark:text-emerald-400">🎉 Course complete</p>
            <p className="mt-1 text-lg font-bold tracking-tight text-foreground dark:text-zinc-100">You&apos;ve finished every module</p>
            <p className="mt-1 text-sm text-muted-foreground dark:text-zinc-500">Head to My training for voice practice and the Arena.</p>
            <Button asChild className="mt-4 rounded-xl bg-emerald-600 text-white shadow-btn-3d hover:bg-emerald-600/90">
              <Link href="/hatch/learn/training">
                Open My training
                <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
              </Link>
            </Button>
          </div>
        </div>
      ) : nextModule ? (
        <div className={cn(LB_CARD_OUTER, 'border-l-[3px] border-l-primary')}>
          <div className="sn-panel-dark-only relative bg-gradient-to-br from-slate-100 via-card to-slate-200/50 p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground dark:text-zinc-400">Where you left off</p>
                <p className="mt-1.5 text-[10px] font-bold uppercase tracking-[0.15em] text-primary">Module {nextModule.order_index + 1}</p>
                <p className="mt-1 text-xl font-bold tracking-tight text-foreground dark:text-zinc-100">{nextModule.title}</p>
              </div>
              <Button asChild className="w-full shrink-0 rounded-xl shadow-btn-3d sm:w-auto">
                <Link href={`/hatch/learn/modules/${nextModule.id}`}>
                  <Play className="mr-2 h-4 w-4 fill-current" aria-hidden />
                  Continue
                </Link>
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* ── RECENT ACTIVITY + COACHING NUDGE (side-by-side from lg when nudge is shown) ── */}
      <div
        className={cn(
          'gap-5',
          role === 'salesrep' && (nudgeLoading || nudge) && 'grid grid-cols-1 items-stretch lg:grid-cols-2',
        )}
      >
        <div className="flex h-full min-h-0 min-w-0 flex-col">
          <div className={cn(LB_TABLE_SHELL, 'flex min-h-0 flex-1 flex-col')}>
            <div className="shrink-0 border-b border-border bg-card px-5 py-4 dark:border-white/10 dark:bg-transparent sm:px-6 sm:py-5">
              <h2 className="text-lg font-bold tracking-tight text-foreground dark:text-zinc-100">Recent activity</h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground dark:text-zinc-400">
                Jump back into modules you&apos;ve started — progress saves automatically.
              </p>
            </div>
            <div className="flex flex-1 flex-col gap-2 p-4">
              {recentModules.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-muted/40 px-4 py-6 text-center text-sm text-muted-foreground dark:border-white/15 dark:bg-muted/20">
                  No activity yet — start your first module
                </div>
              ) : (
                recentModules.map((m) => {
                  const blockPct = recentActivityBlockPct(m);
                  const ps = normalizeStatus(m.progress_status);
                  const rowUi = HATCH_RECENT_ROW[ps];
                  const badgeClass =
                    ps === 'completed'
                      ? 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-900 dark:text-emerald-200'
                      : ps === 'in_progress'
                        ? 'border border-amber-500/35 bg-amber-400/18 text-amber-950 dark:border-yellow-400/35 dark:bg-yellow-500/20 dark:text-yellow-50'
                        : 'border border-red-500/35 bg-red-500/12 text-red-950 dark:border-red-400/40 dark:bg-red-500/15 dark:text-red-100';
                  return (
                    <Link
                      key={m.id}
                      href={`/hatch/learn/modules/${m.id}`}
                      className={cn(
                        'group flex flex-col gap-2.5 rounded-2xl border border-border p-4 text-left transition-colors dark:border-white/[0.08]',
                        rowUi.row,
                      )}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <span
                            className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full ring-2 ring-background', rowUi.dot)}
                            aria-hidden
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-foreground dark:text-zinc-100">{m.title}</p>
                            <p className="text-xs text-muted-foreground">{relativeTime(m.last_touched_at)}</p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span
                            className={cn(
                              'rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide',
                              badgeClass,
                            )}
                          >
                            {ps === 'completed' ? 'Completed' : ps === 'in_progress' ? 'In progress' : 'Not started'}
                          </span>
                          <ChevronRight className="h-4 w-4 text-muted-foreground/50" aria-hidden />
                        </div>
                      </div>
                      <div className="h-1 overflow-hidden rounded-full bg-muted/80 dark:bg-white/10">
                        <div
                          className={cn('h-full rounded-full bg-gradient-to-r transition-all', rowUi.bar)}
                          style={{ width: `${blockPct}%`, minWidth: blockPct > 0 ? 3 : 0 }}
                        />
                      </div>
                    </Link>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {role === 'salesrep' && (nudgeLoading || nudge) && (
          <div className="flex h-full min-h-0 min-w-0 flex-col">
            {nudgeLoading ? (
              <div className="min-h-[12rem] flex-1 animate-pulse rounded-2xl border border-border bg-muted/40 dark:border-white/10 lg:min-h-0" />
            ) : nudge ? (
              <div className={cn(LB_TABLE_SHELL, 'flex min-h-0 flex-1 flex-col')}>
                <div className="shrink-0 border-b border-border bg-card px-5 py-4 dark:border-white/10 dark:bg-transparent sm:px-6 sm:py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Brain className="h-4 w-4 text-primary" aria-hidden />
                    <h2 className="text-lg font-bold tracking-tight text-foreground dark:text-zinc-100">Coaching nudge</h2>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-400/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-amber-950 dark:border-yellow-400/35 dark:bg-yellow-500/15 dark:text-yellow-50">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden />
                      Next step
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground dark:text-zinc-500">
                    Built from your enrollment, module progress, and cohort leaderboard — updated each time you open this page.
                  </p>
                </div>
                <div className="flex min-h-0 flex-1 flex-col gap-4 p-5 sm:px-6 sm:py-5">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Coach note</p>
                    <p className="mt-1.5 text-sm font-medium leading-relaxed text-foreground dark:text-zinc-200">{nudge.message}</p>
                  </div>

                  <div className="rounded-xl border border-border/80 bg-muted/25 px-3 py-3 dark:border-white/10 dark:bg-black/25">
                    <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                      <Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-500 dark:text-yellow-400" aria-hidden />
                      Why this nudge
                    </div>
                    <ul className="mt-2 space-y-2">
                      {coachingNudgeTips.map((line, idx) => (
                        <li
                          key={idx}
                          className="flex gap-2 text-xs leading-snug text-muted-foreground dark:text-zinc-400"
                        >
                          <CheckCircle2
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                            aria-hidden
                          />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-auto space-y-3 border-t border-border/70 pt-4 dark:border-white/10">
                    <Link
                      href="/hatch/learn/leaderboard"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    >
                      Open leaderboard (AI insights)
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                    </Link>
                    <Button
                      asChild
                      variant="outline"
                      className="h-10 w-full shrink-0 rounded-full border-primary/40 bg-transparent px-5 text-primary hover:bg-primary/10 hover:text-primary"
                    >
                      <Link href={nudge.action_href}>{nudge.action_label}</Link>
                    </Button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* ── FLASH LEARNING ── */}
      <FlashLearningCard courseModules={sortedModules} />

      {/* ── LEADERBOARD SNAPSHOT (matches hero / recent-activity chrome) ── */}
      {role === 'salesrep' && lbPreview && lbRankMeter && (
        <div className={cn(LB_CARD_OUTER, 'border-l-[3px] border-l-primary')}>
          <div className="sn-aurora-hero pointer-events-none absolute inset-0 opacity-[0.14] dark:opacity-[0.26]" />
          <div className="sn-panel-dark-only relative bg-gradient-to-br from-slate-100 via-card to-slate-200/50 dark:from-slate-950 dark:via-card dark:to-slate-900/75">
            <div className="flex flex-col gap-6 p-5 sm:p-6">
              <div className="min-w-0">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex min-w-0 items-start gap-3">
                    <div
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary shadow-inner dark:bg-primary/25"
                      aria-hidden
                    >
                      <Trophy className="h-6 w-6" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground dark:text-zinc-500">
                        Hatch leaderboard
                      </p>
                      <h2 className="mt-1 text-xl font-black tracking-tight text-foreground dark:text-zinc-100">
                        Your cohort rank
                      </h2>
                      <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted-foreground dark:text-zinc-400">
                        Live ordering against reps on the same assignment. Modules, quizzes, and streaks feed this board.
                      </p>
                    </div>
                  </div>
                  <Button
                    asChild
                    size="sm"
                    className="shrink-0 rounded-full bg-primary px-4 text-primary-foreground shadow-md hover:bg-primary/90"
                  >
                    <Link href="/hatch/learn/leaderboard">
                      Full board
                      <ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden />
                    </Link>
                  </Button>
                </div>

                <div className="mt-6 flex flex-wrap items-end gap-4 border-t border-border/70 pt-6 dark:border-white/10">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Current rank</p>
                    <p className="mt-1 flex flex-wrap items-baseline gap-2">
                      <span className="text-4xl font-black tabular-nums tracking-tight text-foreground dark:text-zinc-50 sm:text-5xl">
                        #{lbPreview.rank}
                      </span>
                      <span className="text-base font-semibold text-muted-foreground dark:text-zinc-400">
                        of {lbPreview.total} reps
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-400/10 px-3 py-1.5 text-xs font-bold text-amber-950 dark:border-yellow-400/35 dark:bg-yellow-500/10 dark:text-yellow-50">
                    <Zap className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {displayXp.toLocaleString()} XP tracked
                  </div>
                </div>

                <div className="mt-5 max-w-xl">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-muted-foreground">
                    <span>List position</span>
                    <span className="tabular-nums">{lbRankMeter.pct}% toward top</span>
                  </div>
                  <ProgressBar
                    value={Math.min(100, Math.max(0, lbRankMeter.pct))}
                    height={8}
                    color="var(--sn-red)"
                    squareTrack
                  />
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground dark:text-zinc-500">{lbRankMeter.blurb}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── BOTTOM CTAs ── */}
      <div className="flex flex-wrap gap-3 pt-2">
        <Button asChild className="rounded-xl shadow-btn-3d">
          <Link href="/hatch/learn/training">
            <BookOpen className="mr-2 h-4 w-4" aria-hidden />
            My training
            <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
          </Link>
        </Button>
        <Button asChild variant="outline" className="rounded-xl border-border/80 bg-background">
          <Link href="/hatch/learn/history">
            <History className="mr-2 h-4 w-4" aria-hidden />
            History
          </Link>
        </Button>
        {role === 'salesrep' && (
          <Button asChild variant="outline" className="rounded-xl border-border/80 bg-background">
            <Link href="/hatch/learn/leaderboard">
              <Trophy className="mr-2 h-4 w-4" aria-hidden />
              Leaderboard
            </Link>
          </Button>
        )}
      </div>
      </div>
    </HatchLearnDashboardShell>
  );
}