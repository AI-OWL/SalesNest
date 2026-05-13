'use client';

import { type ComponentType, useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Clock3,
  Download,
  GraduationCap,
  Layers3,
  Milestone,
  Send,
  Target,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { utils, writeFileXLSX } from 'xlsx';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout/AppShell';
import { ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY, ENTERPRISE_SURFACE_PANEL } from '@/components/layout/enterprisePageChrome';
import {
  fetchHatchAdminProgress,
  fetchTeamAnalytics,
  getEnhancedDashboard,
  type EnhancedDashboardData,
  type HatchRepProgressRow,
} from '@/features/hatch-admin/api';
import { cn } from '@/lib/utils';
import { GlobalChromeActions } from '@/components/layout/GlobalChromeActions';

async function loadEnhancedDashboard(): Promise<EnhancedDashboardData> {
  const res = await getEnhancedDashboard();
  if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load dashboard');
  return res.data;
}

async function loadHatchAdminProgress(): Promise<{
  reps: HatchRepProgressRow[];
  total_enrolled: number;
  total_completed: number;
  total_graduated: number;
}> {
  const res = await fetchHatchAdminProgress();
  if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load progress');
  return res.data;
}

type TeamAnalyticsPayload = NonNullable<Awaited<ReturnType<typeof fetchTeamAnalytics>>['data']>;

async function loadTeamAnalytics(rangeDays: number): Promise<TeamAnalyticsPayload> {
  const res = await fetchTeamAnalytics(rangeDays);
  if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load team analytics');
  return res.data;
}

const RANGES = [{ id: 7 as const, label: '7D' }, { id: 30 as const, label: '30D' }, { id: 90 as const, label: '90D' }];
type RepRow = HatchRepProgressRow;
type HeatmapCell = TeamAnalyticsPayload['heatmap'][number];

type ThroughputRow = { id: string; title: string; assigned: number; started: number; passed: number; avgScore: number; startRate: number; passRate: number };
type DrilldownRow = { repName: string; teamName: string; status: string; score: number | null };

function pct(v: number): number { return Math.max(0, Math.min(100, Math.round(v))); }
function teamName(rep: RepRow): string {
  const r = rep as RepRow & { team_name?: string | null; team?: string | null; department?: string | null };
  return r.team_name || r.team || r.department || 'Unassigned';
}
function inBucket(score: number, bucket: string): boolean {
  const [a, b] = bucket.split('-').map(Number);
  return Number.isFinite(a) && Number.isFinite(b) && score >= a && score <= b;
}
function completionDelta(series: { completion_pct: number }[]) {
  if (series.length < 2) return 0;
  const start = Math.max(0, series.length - 8);
  return Math.round((series.at(-1)?.completion_pct ?? 0) - (series[start]?.completion_pct ?? 0));
}
function throughput(heatmap: HeatmapCell[]): ThroughputRow[] {
  const by = new Map<string, ThroughputRow & { scoreTotal: number; scoreCount: number }>();
  for (const c of heatmap) {
    const s = (c.status ?? '').toLowerCase();
    const row = by.get(c.module_id) ?? {
      id: c.module_id, title: c.module_title || 'Module', assigned: 0, started: 0, passed: 0,
      avgScore: 0, startRate: 0, passRate: 0, scoreTotal: 0, scoreCount: 0,
    };
    row.assigned += 1;
    if (s === 'in_progress' || s === 'passed' || s === 'failed') row.started += 1;
    if (s === 'passed') row.passed += 1;
    if (typeof c.score === 'number') { row.scoreTotal += c.score; row.scoreCount += 1; }
    by.set(c.module_id, row);
  }
  return [...by.values()].map((r) => ({
    ...r,
    startRate: pct(r.assigned ? (r.started / r.assigned) * 100 : 0),
    passRate: pct(r.started ? (r.passed / r.started) * 100 : 0),
    avgScore: r.scoreCount ? Math.round(r.scoreTotal / r.scoreCount) : 0,
  })).sort((a, b) => b.startRate - a.startRate);
}

function Card({ title, value, subtitle, icon: Icon }: { title: string; value: string; subtitle: string; icon: ComponentType<{ className?: string }> }) {
  return (
    <article className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 py-4')}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <p className="text-[12px] font-medium text-[color:var(--t2)]">{title}</p>
        <span className="rounded-lg bg-[color:var(--s3)] p-1.5"><Icon className="size-4 text-[color:var(--blue)]" /></span>
      </div>
      <p className="text-[30px] font-semibold tracking-[-0.03em] text-[color:var(--t1)]">{value}</p>
      <p className="mt-1 text-[12px] text-[color:var(--t2)]">{subtitle}</p>
    </article>
  );
}

function heatmapAttemptMetrics(rows: HeatmapCell[]) {
  let started = 0;
  let passed = 0;
  let failed = 0;
  for (const h of rows) {
    const s = (h.status ?? '').toLowerCase();
    if (s === 'in_progress' || s === 'passed' || s === 'failed') started += 1;
    if (s === 'passed') passed += 1;
    if (s === 'failed') failed += 1;
  }
  const passRate = started ? pct((passed / started) * 100) : 0;
  return { started, passed, failed, passRate };
}

function staleRepWeight(rep: RepRow): number {
  if (!rep.last_active_at) return 2;
  const t = new Date(rep.last_active_at).getTime();
  if (!Number.isFinite(t)) return 2;
  const days = (Date.now() - t) / (86400 * 1000);
  if (days > 14) return 1.5;
  if (days > 7) return 1.1;
  return 0;
}

function attentionSortKey(rep: RepRow): number {
  return staleRepWeight(rep) * 1000 - rep.progress_percent;
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return '—';
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function ProgramSnapshotPanel({
  organizationName,
  courseTitle,
  courseStatus,
  invitedCount,
  setupCompleted,
  hasDna,
}: {
  organizationName: string;
  courseTitle: string | null;
  courseStatus: string | null;
  invitedCount: number;
  setupCompleted: boolean;
  hasDna: boolean;
}) {
  return (
    <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Program & workspace</h2>
          <p className="mt-1 text-[12px] text-[color:var(--t2)]">Enrollment context admins use for rollout planning.</p>
        </div>
        <span className="rounded-lg bg-[color:var(--s3)] p-1.5"><Milestone className="size-4 text-[color:var(--blue)]" /></span>
      </div>
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3">
          <dt className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">Organization</dt>
          <dd className="mt-1 text-[14px] font-semibold text-[color:var(--t1)]">{organizationName || 'Workspace'}</dd>
        </div>
        <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3">
          <dt className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">Active course</dt>
          <dd className="mt-1 text-[14px] font-semibold leading-snug text-[color:var(--t1)]">{courseTitle?.trim() || 'Not set'}</dd>
          {courseStatus ? <p className="mt-0.5 text-[12px] capitalize text-[color:var(--t2)]">{courseStatus}</p> : null}
        </div>
        <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3">
          <dt className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">Invites sent</dt>
          <dd className="mt-1 text-[22px] font-semibold tabular-nums text-[color:var(--t1)]">{invitedCount}</dd>
        </div>
        <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3">
          <dt className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">Readiness</dt>
          <dd className="mt-1 flex flex-wrap gap-2 text-[12px] text-[color:var(--t2)]">
            <span className={cn('rounded-[6px] px-2 py-0.5 ring-1', setupCompleted ? 'bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] text-[color:var(--t1)] ring-[color:var(--line2)]' : 'ring-[color:var(--line2)]')}>
              Setup {setupCompleted ? 'complete' : 'in progress'}
            </span>
            <span className={cn('rounded-[6px] px-2 py-0.5 ring-1', hasDna ? 'bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] text-[color:var(--t1)] ring-[color:var(--line2)]' : 'ring-[color:var(--line2)]')}>
              DNA {hasDna ? 'on file' : 'missing'}
            </span>
          </dd>
        </div>
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/hatch/admin/invite" className="rounded-[8px] bg-[color:var(--blue)] px-3 py-2 text-[12px] font-semibold text-white">Manage invites</Link>
        <Link href="/hatch/admin" className="rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-[12px] font-semibold text-[color:var(--t1)]">Admin overview</Link>
      </div>
    </div>
  );
}

type PipelineDatum = { stage: string; count: number; fill: string };

function TeamPipelinePanel({ data }: { data: PipelineDatum[] }) {
  const total = data.reduce((s, d) => s + d.count, 0);
  return (
    <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Team pipeline</h2>
          <p className="mt-1 text-[12px] text-[color:var(--t2)]">Enrollment funnel from dashboard stats.</p>
        </div>
        <span className="rounded-lg bg-[color:var(--s3)] p-1.5"><Users className="size-4 text-[color:var(--blue)]" /></span>
      </div>
      <div className="mb-4 flex h-3 overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--s4)_70%,var(--s3)_30%)] ring-1 ring-[color:var(--line2)]">
        {total === 0 ? (
          <div className="h-full w-full bg-[color:var(--s3)]" />
        ) : (
          data.map((d) => (
            <div
              key={d.stage}
              className="h-full min-w-px transition-[width] duration-300"
              style={{ width: `${(d.count / total) * 100}%`, backgroundColor: d.fill }}
              title={`${d.stage}: ${d.count}`}
            />
          ))
        )}
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {data.map((d) => (
          <li key={d.stage} className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5">
            <p className="text-[11px] font-medium text-[color:var(--t3)]">{d.stage}</p>
            <p className="mt-0.5 text-[20px] font-semibold tabular-nums text-[color:var(--t1)]">{d.count}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AttentionRepsPanel({ reps }: { reps: RepRow[] }) {
  const ranked = useMemo(
    () => [...reps].sort((a, b) => attentionSortKey(b) - attentionSortKey(a)).slice(0, 8),
    [reps],
  );
  if (reps.length === 0) return null;
  return (
    <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Coaching attention</h2>
          <p className="mt-1 text-[12px] text-[color:var(--t2)]">Reps ranked by stale activity and low progress (top 8).</p>
        </div>
        <span className="rounded-lg bg-[color:var(--s3)] p-1.5"><AlertTriangle className="size-4 text-amber-500" /></span>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-[12px]">
          <thead>
            <tr className="border-b border-[color:var(--line2)] text-[color:var(--t2)]">
              <th className="px-2 py-2 font-medium">Rep</th>
              <th className="px-2 py-2 font-medium">Progress</th>
              <th className="px-2 py-2 font-medium">Avg score</th>
              <th className="px-2 py-2 font-medium">Last active</th>
              <th className="px-2 py-2 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {ranked.map((r) => (
              <tr key={r.user_id} className="border-b border-[color:color-mix(in_oklab,white_8%,transparent)] text-[color:var(--t1)]">
                <td className="px-2 py-2 font-medium">{r.full_name ?? r.email ?? r.user_id}</td>
                <td className="px-2 py-2 tabular-nums">{r.progress_percent}%</td>
                <td className="px-2 py-2 tabular-nums">{typeof r.avg_score === 'number' ? Math.round(r.avg_score) : '—'}</td>
                <td className="px-2 py-2 text-[color:var(--t2)]">{formatShortDate(r.last_active_at)}</td>
                <td className="px-2 py-2 capitalize text-[color:var(--t2)]">{r.enrollment_status.replace(/_/g, ' ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[11px] text-[color:var(--t3)]">Tip: pair with 1:1 coaching when progress is flat and last active is older than a week.</p>
    </div>
  );
}

function ProgressDistributionChart({ reps }: { reps: RepRow[] }) {
  const buckets = useMemo(() => {
    const b = [
      { label: '0–24%', min: 0, max: 24, count: 0 },
      { label: '25–49%', min: 25, max: 49, count: 0 },
      { label: '50–74%', min: 50, max: 74, count: 0 },
      { label: '75–100%', min: 75, max: 100, count: 0 },
    ];
    for (const r of reps) {
      const p = Math.max(0, Math.min(100, r.progress_percent));
      const slot = b.find((x) => p >= x.min && p <= x.max) ?? b[b.length - 1]!;
      slot.count += 1;
    }
    return b;
  }, [reps]);
  if (reps.length === 0) return null;
  return (
    <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
      <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Rep progress distribution</h2>
      <p className="mt-1 text-[12px] text-[color:var(--t2)]">How far along enrolled reps are in the program.</p>
      <div className="mt-4 h-[220px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={buckets}>
            <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" />
            <XAxis dataKey="label" stroke="var(--t3)" fontSize={11} />
            <YAxis stroke="var(--t3)" fontSize={11} allowDecimals={false} />
            <Tooltip formatter={(v: number) => [v, 'Reps']} />
            <Bar dataKey="count" fill="#6366f1" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function CompletionLiftChart({ completion }: { completion: { date: string; completion_pct: number }[] }) {
  const deltas = useMemo(() => {
    if (completion.length < 2) return [];
    return completion.slice(1).map((pt, i) => ({
      date: pt.date,
      lift: Math.round((pt.completion_pct ?? 0) - (completion[i]?.completion_pct ?? 0)),
    }));
  }, [completion]);
  if (deltas.length === 0) return null;
  return (
    <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
      <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Day-over-day completion lift</h2>
      <p className="mt-1 text-[12px] text-[color:var(--t2)]">Change in team completion % vs previous point (selected range).</p>
      <div className="mt-4 h-[220px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={deltas}>
            <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" />
            <XAxis dataKey="date" stroke="var(--t3)" fontSize={10} tickFormatter={(d) => String(d).slice(5)} />
            <YAxis stroke="var(--t3)" fontSize={11} />
            <Tooltip formatter={(v: number) => [`${v >= 0 ? '+' : ''}${v}%`, 'Δ Completion']} />
            <Line type="monotone" dataKey="lift" stroke="#22c55e" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default function LearningAnalyticsClient() {
  const [rangeDays, setRangeDays] = useState<7 | 30 | 90>(30);
  const [mode, setMode] = useState<'top' | 'bottom'>('top');
  const [drilldown, setDrilldown] = useState<{ title: string; rows: DrilldownRow[] } | null>(null);

  const { data: dashboard } = useQuery({ queryKey: ['analytics-dashboard'], queryFn: loadEnhancedDashboard, staleTime: 60_000 });
  const { data: progress } = useQuery({ queryKey: ['analytics-progress'], queryFn: loadHatchAdminProgress, staleTime: 30_000 });
  const { data: team } = useQuery({ queryKey: ['analytics-team', rangeDays], queryFn: () => loadTeamAnalytics(rangeDays), staleTime: 30_000 });

  const reps = useMemo(() => progress?.reps ?? [], [progress]);
  const heatmap = useMemo(() => team?.heatmap ?? [], [team]);
  const completion = useMemo(() => team?.completion_over_time ?? [], [team]);
  const repsById = useMemo(() => new Map(reps.map((r) => [r.user_id, r])), [reps]);
  const rows = useMemo(() => throughput(heatmap), [heatmap]);
  const chartRows = mode === 'top' ? rows.slice(0, 6) : [...rows].reverse().slice(0, 6);
  const scoreDist = useMemo(() => (team?.score_distribution ?? []).map((x) => ({ bucket: x.label, reps: x.count })), [team]);
  const statusMix = useMemo(() => {
    const c = { passed: 0, in_progress: 0, failed: 0, not_started: 0 };
    for (const h of heatmap) {
      const s = (h.status ?? 'not_started').toLowerCase() as keyof typeof c;
      if (s in c) c[s] += 1;
    }
    return [
      { name: 'Passed', value: c.passed, fill: '#3b82f6' },
      { name: 'In progress', value: c.in_progress, fill: '#60a5fa' },
      { name: 'Failed', value: c.failed, fill: '#f59e0b' },
      { name: 'Not started', value: c.not_started, fill: '#64748b' },
    ].filter((x) => x.value > 0);
  }, [heatmap]);

  const recentActive = useMemo(() => {
    const now = Date.now();
    return reps.filter((r) => {
      if (!r.last_active_at) return false;
      const t = new Date(r.last_active_at).getTime();
      return Number.isFinite(t) && now - t <= 7 * 24 * 60 * 60 * 1000;
    }).length;
  }, [reps]);

  const staleRepCount = useMemo(() => {
    const cutoff = Date.now() - 14 * 86400000;
    return reps.filter((r) => {
      if (!r.last_active_at) return true;
      const t = new Date(r.last_active_at).getTime();
      return !Number.isFinite(t) || t < cutoff;
    }).length;
  }, [reps]);

  const attemptMetrics = useMemo(() => heatmapAttemptMetrics(heatmap), [heatmap]);

  const avgRepScoreDisp = useMemo(() => {
    const withScores = reps.filter((r): r is RepRow & { avg_score: number } => typeof r.avg_score === 'number');
    if (withScores.length === 0) return null;
    return Math.round(withScores.reduce((a, r) => a + r.avg_score, 0) / withScores.length);
  }, [reps]);

  const modulesWithActivity = useMemo(() => new Set(heatmap.map((h) => h.module_id)).size, [heatmap]);

  const teamStats = dashboard?.team_stats;
  const pipelineStages = useMemo((): PipelineDatum[] => {
    if (!teamStats) {
      return [
        { stage: 'Enrolled', count: 0, fill: '#3b82f6' },
        { stage: 'In progress', count: 0, fill: '#60a5fa' },
        { stage: 'Completed', count: 0, fill: '#22c55e' },
        { stage: 'Graduated', count: 0, fill: '#a855f7' },
      ];
    }
    return [
      { stage: 'Enrolled', count: teamStats.total_enrolled, fill: '#3b82f6' },
      { stage: 'In progress', count: teamStats.in_progress, fill: '#60a5fa' },
      { stage: 'Completed', count: teamStats.completed, fill: '#22c55e' },
      { stage: 'Graduated', count: teamStats.graduated, fill: '#a855f7' },
    ];
  }, [teamStats]);

  const exportWorkbook = () => {
    const wb = utils.book_new();
    utils.book_append_sheet(wb, utils.json_to_sheet([
      { metric: 'range_days', value: rangeDays },
      { metric: 'modules_published', value: dashboard?.course_summary?.module_count ?? 0 },
      { metric: 'rows_exported', value: rows.length },
    ]), 'summary');
    utils.book_append_sheet(wb, utils.json_to_sheet(rows.map((r) => ({
      module: r.title, assigned: r.assigned, started: r.started, start_rate_pct: r.startRate, passed: r.passed, pass_rate_pct: r.passRate, avg_score: r.avgScore || '',
    }))), 'modules');
    utils.book_append_sheet(wb, utils.json_to_sheet(reps.map((r) => ({
      rep_name: r.full_name ?? r.email ?? r.user_id, team: teamName(r), progress_percent: r.progress_percent, avg_score: r.avg_score ?? '', last_active_at: r.last_active_at ?? '',
    }))), 'reps');
    writeFileXLSX(wb, `analytics-report-${rangeDays}d.xlsx`);
  };

  const noData = reps.length === 0 && heatmap.length === 0;

  return (
    <ProtectedRoute>
      <AppShell enterpriseFrame>
        <div className={cn('flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
          <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>
            <header className="flex flex-col gap-4 border-b border-[color:var(--line2)] pb-6">
              <p className="text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--t2)]">Analytics Hub</p>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold tracking-[-0.04em] text-[color:var(--t1)]">Admin Analytics Command Center</h1>
                  <p className="mt-1 max-w-[72ch] text-[13px] leading-relaxed text-[color:var(--t2)]">Backend-bound analytics only.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={exportWorkbook} className="inline-flex items-center gap-1.5 rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-[12px] font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s3)]">
                    <Download className="size-3.5" /> Export workbook
                  </button>
                  <div className="inline-flex items-center gap-2">
                    <div className="inline-flex items-center gap-2 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-1">
                      {RANGES.map((r) => (
                        <button key={r.id} type="button" onClick={() => setRangeDays(r.id)} className={cn('rounded-[8px] px-3 py-1.5 text-[12px] font-semibold', rangeDays === r.id ? 'bg-[color:var(--blue)] text-white' : 'text-[color:var(--t2)]')}>
                          {r.label}
                        </button>
                      ))}
                    </div>
                    <GlobalChromeActions />
                  </div>
                </div>
              </div>
            </header>

            {noData ? (
              <section className={cn(ENTERPRISE_SURFACE_PANEL, 'mt-6 p-6')}>
                <h2 className="text-[16px] font-semibold text-[color:var(--t1)]">No analytics data yet</h2>
                <p className="mt-2 text-[13px] text-[color:var(--t2)]">Invite reps and assign modules to populate analytics.</p>
                <div className="mt-4 flex gap-2">
                  <Link href="/hatch/admin/invite" className="rounded-[8px] bg-[color:var(--blue)] px-3 py-2 text-[12px] font-semibold text-white">Invite reps</Link>
                  <Link href="/library" className="rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-[12px] font-semibold text-[color:var(--t1)]">Assign modules</Link>
                </div>
              </section>
            ) : null}

            <section className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Card title="Total reps" value={String(reps.length)} subtitle="Tracked in workspace" icon={Users} />
              <Card title="Recently active reps" value={String(recentActive)} subtitle="Active in last 7 days" icon={Clock3} />
              <Card title="Modules published" value={String(dashboard?.course_summary?.module_count ?? team?.modules_published ?? 0)} subtitle="In library" icon={BookOpen} />
              <Card title="Completion trend" value={`${completionDelta(completion) >= 0 ? '+' : ''}${completionDelta(completion)}%`} subtitle={`vs prior window (${rangeDays}D)`} icon={TrendingUp} />
            </section>

            {!noData ? (
              <section className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Card title="Avg program progress" value={`${Math.round(teamStats?.avg_progress_percent ?? 0)}%`} subtitle="Team-wide from dashboard" icon={Target} />
                <Card title="Pass rate on attempts" value={`${attemptMetrics.passRate}%`} subtitle={attemptMetrics.started ? `${attemptMetrics.passed} passed · ${attemptMetrics.started} started` : 'No graded attempts yet'} icon={UserCheck} />
                <Card title="At-risk reps" value={String(staleRepCount)} subtitle="Stale 14d+ or never active" icon={AlertTriangle} />
                <Card title="Avg rep score" value={avgRepScoreDisp !== null ? String(avgRepScoreDisp) : '—'} subtitle={avgRepScoreDisp !== null ? 'Across reps with scores' : 'No score data yet'} icon={GraduationCap} />
              </section>
            ) : null}

            {!noData ? (
              <section className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Card title="Invites sent" value={String(dashboard?.invited_count ?? 0)} subtitle="Historical workspace invites" icon={Send} />
                <Card title="Modules with activity" value={String(modulesWithActivity)} subtitle={`Of ${dashboard?.course_summary?.module_count ?? team?.modules_published ?? 0} published`} icon={Layers3} />
                <Card title="Completed reps" value={String(teamStats?.completed ?? progress?.total_completed ?? 0)} subtitle={`${teamStats?.graduated ?? progress?.total_graduated ?? 0} graduated`} icon={Activity} />
                <Card title="Failed attempts" value={String(attemptMetrics.failed)} subtitle="In selected range & heatmap" icon={AlertTriangle} />
              </section>
            ) : null}

            {!noData && dashboard ? (
              <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-12">
                <div className="xl:col-span-6">
                  <ProgramSnapshotPanel
                    organizationName={dashboard.organization_name}
                    courseTitle={dashboard.course_summary?.title ?? null}
                    courseStatus={dashboard.course_summary?.status ?? null}
                    invitedCount={dashboard.invited_count}
                    setupCompleted={dashboard.setup_completed}
                    hasDna={dashboard.has_company_dna}
                  />
                </div>
                <div className="xl:col-span-6">
                  <TeamPipelinePanel data={pipelineStages} />
                </div>
              </div>
            ) : null}

            <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-12">
              <section className="xl:col-span-8">
                <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
                  <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Completion trend over time</h2>
                  <div className="h-[260px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={completion}>
                        <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" />
                        <XAxis dataKey="date" stroke="var(--t3)" fontSize={11} />
                        <YAxis stroke="var(--t3)" fontSize={11} domain={[0, 100]} />
                        <Tooltip formatter={(v: number) => [`${Math.round(v)}%`, 'Completion']} />
                        <Area type="monotone" dataKey="completion_pct" stroke="#3b82f6" fill="#3b82f640" strokeWidth={2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </section>
              <section className="xl:col-span-4">
                <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
                  <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Module status mix</h2>
                  <div className="h-[260px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={statusMix} dataKey="value" nameKey="name" innerRadius={52} outerRadius={84}>
                          {statusMix.map((s) => <Cell key={s.name} fill={s.fill} />)}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </section>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
              <section>
                <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Module throughput comparison</h2>
                    <div className="inline-flex rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-1 text-[11px]">
                      <button type="button" onClick={() => setMode('top')} className={cn('rounded-[6px] px-2.5 py-1 font-semibold', mode === 'top' ? 'bg-[color:var(--blue)] text-white' : 'text-[color:var(--t2)]')}>Top</button>
                      <button type="button" onClick={() => setMode('bottom')} className={cn('rounded-[6px] px-2.5 py-1 font-semibold', mode === 'bottom' ? 'bg-[color:var(--blue)] text-white' : 'text-[color:var(--t2)]')}>Bottom</button>
                    </div>
                  </div>
                  <div className="h-[260px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartRows}>
                        <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" />
                        <XAxis dataKey="title" stroke="var(--t3)" fontSize={11} tickFormatter={(v) => String(v).slice(0, 12)} />
                        <YAxis stroke="var(--t3)" fontSize={11} domain={[0, 100]} />
                        <Tooltip formatter={(v: number) => [`${v}%`, 'Start rate']} />
                        <Bar dataKey="startRate" fill="#60a5fa" radius={[6, 6, 0, 0]} onClick={(p: ThroughputRow) => {
                          const drows = heatmap.filter((c) => c.module_id === p.id).map((c) => {
                            const rep = repsById.get(c.user_id);
                            return { repName: c.rep_name, teamName: rep ? teamName(rep) : 'Unassigned', status: c.status, score: c.score };
                          });
                          setDrilldown({ title: `Rep detail · ${p.title}`, rows: drows });
                        }} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </section>
              <section>
                <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
                  <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Team score distribution</h2>
                  <div className="h-[260px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={scoreDist}>
                        <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" />
                        <XAxis dataKey="bucket" stroke="var(--t3)" fontSize={11} />
                        <YAxis stroke="var(--t3)" fontSize={11} />
                        <Tooltip formatter={(v: number) => [v, 'Reps']} />
                        <Bar dataKey="reps" fill="#3b82f6" radius={[6, 6, 0, 0]} onClick={(p: { bucket: string }) => {
                          const drows = heatmap.filter((c) => typeof c.score === 'number' && inBucket(c.score, p.bucket)).map((c) => {
                            const rep = repsById.get(c.user_id);
                            return { repName: c.rep_name, teamName: rep ? teamName(rep) : 'Unassigned', status: c.status, score: c.score };
                          });
                          setDrilldown({ title: `Rep detail · Score bucket ${p.bucket}`, rows: drows });
                        }} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </section>
            </div>

            {!noData ? (
              <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-12">
                <div className="xl:col-span-6">
                  <ProgressDistributionChart reps={reps} />
                </div>
                <div className="xl:col-span-6">
                  <CompletionLiftChart completion={completion} />
                </div>
              </div>
            ) : null}

            {!noData && reps.length > 0 ? (
              <div className="mt-6">
                <AttentionRepsPanel reps={reps} />
              </div>
            ) : null}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-5 py-4 text-[13px] text-[color:var(--t2)]">
              <span className="inline-flex items-center gap-2"><Activity className="size-4 text-[color:var(--blue)]" />Use Team page for rep-level coaching views.</span>
              <div className="inline-flex items-center gap-3">
                <Link href="/team" className="inline-flex items-center gap-1 font-semibold text-[color:var(--blue)]"><Users className="size-4" />Team practice</Link>
                <Link href="/analytics/skills" className="inline-flex items-center gap-1 font-semibold text-[color:var(--t1)] hover:text-[color:var(--blue)]"><GraduationCap className="size-4" />Skill analytics</Link>
                <Link href="/library" className="inline-flex items-center gap-1 font-semibold text-[color:var(--t1)] hover:text-[color:var(--blue)]"><Layers3 className="size-4" />Module library</Link>
              </div>
            </div>
          </div>
        </div>

        {drilldown ? (
          <div className="fixed inset-0 z-50 bg-black/50">
            <div className="ml-auto h-full w-full max-w-[520px] border-l border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
              <div className="mb-4 flex items-start justify-between">
                <div>
                  <h3 className="text-[15px] font-semibold text-[color:var(--t1)]">{drilldown.title}</h3>
                  <p className="text-[12px] text-[color:var(--t2)]">Rep-level details.</p>
                </div>
                <button type="button" onClick={() => setDrilldown(null)} className="rounded-[8px] border border-[color:var(--line2)] p-1.5 text-[color:var(--t2)]"><X className="size-4" /></button>
              </div>
              <div className="max-h-[calc(100vh-120px)] overflow-y-auto">
                <table className="min-w-full text-left text-[12px]">
                  <thead><tr className="border-b border-[color:var(--line2)] text-[color:var(--t2)]"><th className="px-2 py-2">Rep</th><th className="px-2 py-2">Team</th><th className="px-2 py-2">Status</th><th className="px-2 py-2">Score</th></tr></thead>
                  <tbody>
                    {drilldown.rows.map((r, i) => (
                      <tr key={`${r.repName}-${i}`} className="border-b border-[color:color-mix(in_oklab,white_8%,transparent)] text-[color:var(--t1)]">
                        <td className="px-2 py-2">{r.repName}</td><td className="px-2 py-2">{r.teamName}</td><td className="px-2 py-2">{r.status}</td><td className="px-2 py-2">{r.score ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : null}
      </AppShell>
    </ProtectedRoute>
  );
}
