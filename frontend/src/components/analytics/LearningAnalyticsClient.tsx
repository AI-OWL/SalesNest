'use client';

import { type ComponentType, useMemo, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  ChevronRight,
  Clock3,
  Download,
  GraduationCap,
  Layers3,
  Milestone,
  Send,
  Star,
  Target,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  RadialBar,
  RadialBarChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { utils, writeFileXLSX } from 'xlsx';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout/AppShell';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_PANEL,
} from '@/components/layout/enterprisePageChrome';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import {
  fetchHatchAdminProgress,
  fetchTeamAnalytics,
  getEnhancedDashboard,
  type EnhancedDashboardData,
  type HatchRepProgressRow,
} from '@/features/hatch-admin/api';
import { cn } from '@/lib/utils';

// ─── Data loaders ─────────────────────────────────────────────────────────────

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

// ─── Constants ────────────────────────────────────────────────────────────────

const RANGES = [
  { id: 7 as const, label: '7D' },
  { id: 30 as const, label: '30D' },
  { id: 90 as const, label: '90D' },
];

type RepRow = HatchRepProgressRow;
type HeatmapCell = TeamAnalyticsPayload['heatmap'][number];
type ThroughputRow = {
  id: string; title: string; assigned: number; started: number; passed: number;
  avgScore: number; startRate: number; passRate: number;
};
type DrilldownRow = { repName: string; teamName: string; status: string; score: number | null };
type PipelineDatum = { name: string; value: number; fill: string };

// ─── Utility functions ─────────────────────────────────────────────────────────

function pct(v: number): number { return Math.max(0, Math.min(100, Math.round(v))); }

function teamName(rep: RepRow): string {
  const r = rep as RepRow & { team_name?: string | null; team?: string | null; department?: string | null };
  return r.team_name || r.team || r.department || 'Unassigned';
}

function inBucket(score: number, bucket: string): boolean {
  const [a, b] = bucket.split('-').map(Number);
  return Number.isFinite(a) && Number.isFinite(b) && score >= a && score <= b;
}

function completionDelta(series: { completion_pct: number }[]): number {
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

function heatmapAttemptMetrics(rows: HeatmapCell[]) {
  let started = 0, passed = 0, failed = 0;
  for (const h of rows) {
    const s = (h.status ?? '').toLowerCase();
    if (s === 'in_progress' || s === 'passed' || s === 'failed') started += 1;
    if (s === 'passed') passed += 1;
    if (s === 'failed') failed += 1;
  }
  return { started, passed, failed, passRate: started ? pct((passed / started) * 100) : 0 };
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

// ─── Section header ────────────────────────────────────────────────────────────

function SectionHeader({
  title, subtitle, icon: Icon, action,
}: {
  title: string;
  subtitle?: string;
  icon?: ComponentType<{ className?: string }>;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="flex items-start gap-3">
        {Icon ? (
          <span className="mt-0.5 rounded-lg bg-[color:var(--s3)] p-1.5 ring-1 ring-[color:var(--line2)]">
            <Icon className="size-3.5 text-[color:var(--blue)]" />
          </span>
        ) : null}
        <div>
          <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">{subtitle}</p> : null}
        </div>
      </div>
      {action ?? null}
    </div>
  );
}

// ─── KPI Card ──────────────────────────────────────────────────────────────────

function KpiCard({
  title, value, subtitle, icon: Icon, trend, trendLabel,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: ComponentType<{ className?: string }>;
  trend?: 'up' | 'down' | 'neutral';
  trendLabel?: string;
}) {
  const trendColor =
    trend === 'up' ? 'text-emerald-400' :
    trend === 'down' ? 'text-red-400' :
    'text-[color:var(--t2)]';
  const TrendIcon = trend === 'up' ? TrendingUp : trend === 'down' ? TrendingDown : null;

  return (
    <article className={cn(ENTERPRISE_SURFACE_PANEL, 'group relative overflow-hidden px-5 py-4 transition-shadow hover:shadow-lg')}>
      <div className="absolute inset-0 -z-10 bg-gradient-to-br from-[color:color-mix(in_oklab,var(--blue)_5%,transparent)] to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
      <div className="mb-3 flex items-start justify-between gap-2">
        <p className="text-[13px] font-medium leading-snug tracking-[-0.02em] text-[color:var(--t2)]">{title}</p>
        <span className="rounded-lg bg-[color:var(--s3)] p-1.5 ring-1 ring-[color:var(--line2)]">
          <Icon className="size-3.5 text-[color:var(--blue)]" />
        </span>
      </div>
      <p className="text-[clamp(1.875rem,3.6vw,2.35rem)] font-semibold leading-[1.05] tracking-[-0.045em] tabular-nums text-[color:var(--t1)] [font-variant-numeric:tabular-nums]">{value}</p>
      <div className="mt-1.5 flex items-center gap-1.5">
        {TrendIcon ? <TrendIcon className={cn('size-3 flex-shrink-0', trendColor)} /> : null}
        {trendLabel ? <span className={cn('text-[11px] font-medium', trendColor)}>{trendLabel}</span> : null}
        <span className="truncate text-[12px] text-[color:var(--t1)]">{subtitle}</span>
      </div>
    </article>
  );
}

// ─── Team velocity panel (radial ring + pipeline) ─────────────────────────────

function TeamVelocityPanel({
  completionPct, passRate, pipelineStages,
}: {
  completionPct: number;
  passRate: number;
  pipelineStages: PipelineDatum[];
}) {
  const ringData = [
    { name: 'Completion', value: Math.max(1, completionPct), fill: '#3b82f6' },
    { name: 'Pass rate', value: Math.max(1, passRate), fill: '#22c55e' },
  ];
  const totalPipeline = pipelineStages.reduce((s, d) => s + d.value, 0);

  return (
    <div className={cn(ENTERPRISE_SURFACE_PANEL, 'flex h-full flex-col px-5 pb-5 pt-6')}>
      <SectionHeader title="Team velocity" subtitle="Completion vs. pass rate at a glance" icon={Zap} />

      <div className="relative h-[172px] w-full flex-shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <RadialBarChart
            cx="50%" cy="100%"
            innerRadius="55%" outerRadius="95%"
            data={ringData}
            startAngle={180} endAngle={0}
          >
            <RadialBar
              dataKey="value"
              cornerRadius={6}
              background={{ fill: 'rgba(255,255,255,0.04)' }}
            />
            <Tooltip
              wrapperStyle={{ background: 'transparent', border: 'none', boxShadow: 'none', padding: 0 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0];
                return (
                  <div className="rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-2 text-[12px] shadow-xl">
                    <p className="font-semibold text-[color:var(--t1)]">{d?.name}</p>
                    <p className="text-[color:var(--t2)]">{d?.value}%</p>
                  </div>
                );
              }}
            />
          </RadialBarChart>
        </ResponsiveContainer>
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center pb-4">
          <p className="text-[28px] font-bold tabular-nums text-[color:var(--t1)]">{completionPct}%</p>
          <p className="text-[11px] text-[color:var(--t2)]">completion</p>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-center gap-5">
        {ringData.map((d) => (
          <div key={d.name} className="flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ backgroundColor: d.fill }} />
            <span className="text-[11px] text-[color:var(--t2)]">{d.name}</span>
            <span className="text-[12px] font-semibold tabular-nums text-[color:var(--t1)]">{d.value}%</span>
          </div>
        ))}
      </div>

      <div className="mt-5 border-t border-[color:var(--line2)] pt-4">
        <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">Enrollment pipeline</p>
        <div className="mb-3 flex h-2 overflow-hidden rounded-full bg-[color:var(--s3)]">
          {totalPipeline === 0 ? (
            <div className="h-full w-full" />
          ) : (
            pipelineStages.map((d) => (
              <div
                key={d.name}
                className="h-full min-w-px transition-[width] duration-500"
                style={{ width: `${(d.value / totalPipeline) * 100}%`, backgroundColor: d.fill }}
                title={`${d.name}: ${d.value}`}
              />
            ))
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {pipelineStages.map((d) => (
            <div key={d.name} className="flex items-center gap-2">
              <span className="size-2 flex-shrink-0 rounded-full" style={{ backgroundColor: d.fill }} />
              <span className="text-[11px] text-[color:var(--t2)]">{d.name}</span>
              <span className="ml-auto text-[12px] font-semibold tabular-nums text-[color:var(--t1)]">{d.value}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Program snapshot ─────────────────────────────────────────────────────────

function ProgramSnapshotPanel({
  organizationName, courseTitle, courseStatus, invitedCount, setupCompleted, hasDna,
}: {
  organizationName: string;
  courseTitle: string | null;
  courseStatus: string | null;
  invitedCount: number;
  setupCompleted: boolean;
  hasDna: boolean;
}) {
  return (
    <div className={cn(ENTERPRISE_SURFACE_PANEL, 'flex h-full flex-col px-5 pb-5 pt-6')}>
      <SectionHeader title="Program & workspace" subtitle="Enrollment context for rollout planning" icon={Milestone} />
      <dl className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
        {[
          { label: 'Organization', value: organizationName || 'Workspace', sub: null, badges: null },
          { label: 'Active course', value: courseTitle?.trim() || 'Not set', sub: courseStatus, badges: null },
          { label: 'Invites sent', value: String(invitedCount), sub: null, badges: null },
          {
            label: 'Readiness', value: null, sub: null,
            badges: [
              { text: `Setup ${setupCompleted ? 'complete' : 'in progress'}`, active: setupCompleted },
              { text: `DNA ${hasDna ? 'on file' : 'missing'}`, active: hasDna },
            ],
          },
        ].map((item) => (
          <div key={item.label} className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3">
            <dt className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">{item.label}</dt>
            {item.value !== null ? (
              <>
                <dd className="mt-1 text-[14px] font-semibold leading-snug text-[color:var(--t1)]">{item.value}</dd>
                {item.sub ? <p className="mt-0.5 text-[12px] capitalize text-[color:var(--t2)]">{item.sub}</p> : null}
              </>
            ) : (
              <dd className="mt-1.5 flex flex-wrap gap-1.5">
                {item.badges?.map((b) => (
                  <span
                    key={b.text}
                    className={cn(
                      'rounded-[6px] px-2 py-0.5 text-[12px] ring-1',
                      b.active
                        ? 'bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] text-[color:var(--t1)] ring-[color:var(--line2)]'
                        : 'text-[color:var(--t2)] ring-[color:var(--line2)]',
                    )}
                  >
                    {b.text}
                  </span>
                ))}
              </dd>
            )}
          </div>
        ))}
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/hatch/admin/invite" className="rounded-[8px] bg-[color:var(--blue)] px-3 py-2 text-[12px] font-semibold text-white transition-opacity hover:opacity-90">
          Manage invites
        </Link>
        <Link href="/hatch/admin" className="rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-[12px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]">
          Admin overview
        </Link>
      </div>
    </div>
  );
}

// ─── Module status donut with inline legend ───────────────────────────────────

function ModuleStatusDonut({ data }: { data: { name: string; value: number; fill: string }[] }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className={cn(ENTERPRISE_SURFACE_PANEL, 'flex h-full flex-col px-5 pb-5 pt-6')}>
      <SectionHeader title="Module status mix" subtitle="Status breakdown across all heatmap entries" />
      {total === 0 ? (
        <p className="py-8 text-center text-[12px] text-[color:var(--t2)]">No heatmap data in range.</p>
      ) : (
        <div className="flex flex-1 items-center gap-4">
          <div className="h-[180px] w-[180px] flex-shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data} dataKey="value" nameKey="name"
                  innerRadius={52} outerRadius={80} strokeWidth={0} paddingAngle={2}
                >
                  {data.map((s) => <Cell key={s.name} fill={s.fill} />)}
                </Pie>
                <Tooltip
                  wrapperStyle={{ background: 'transparent', border: 'none', boxShadow: 'none', padding: 0 }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0];
                    const share = total ? Math.round(((d?.value as number) / total) * 100) : 0;
                    return (
                      <div className="rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-2 text-[12px] shadow-xl">
                        <p className="font-semibold text-[color:var(--t1)]">{d?.name}</p>
                        <p className="text-[color:var(--t2)]">{d?.value} entries · {share}%</p>
                      </div>
                    );
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="flex-1 space-y-3">
            {data.map((d) => {
              const share = total ? Math.round((d.value / total) * 100) : 0;
              return (
                <li key={d.name}>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="h-2 w-2 flex-shrink-0 rounded-[3px]" style={{ backgroundColor: d.fill }} />
                      <span className="text-[12px] text-[color:var(--t1)]">{d.name}</span>
                    </div>
                    <span className="text-[12px] font-semibold tabular-nums text-[color:var(--t1)]">{share}%</span>
                  </div>
                  <div className="h-1 overflow-hidden rounded-full bg-[color:var(--s3)]">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${share}%`, backgroundColor: d.fill }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

// ─── Score vs Progress scatter chart ──────────────────────────────────────────

type ScatterDatum = { x: number; y: number; name: string };

function ScatterTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: ScatterDatum }> }) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  return (
    <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5 shadow-xl text-[12px]">
      <p className="mb-1 font-semibold text-[color:var(--t1)]">{d?.name ?? 'Rep'}</p>
      <div className="flex gap-4">
        <span className="text-[color:var(--t2)]">Progress: <span className="font-medium text-[color:var(--t1)]">{d?.x}%</span></span>
        <span className="text-[color:var(--t2)]">Score: <span className="font-medium text-[color:var(--t1)]">{d?.y}</span></span>
      </div>
    </div>
  );
}

function ScoreVsProgressScatter({ reps }: { reps: RepRow[] }) {
  const data = useMemo(
    () =>
      reps
        .filter((r): r is RepRow & { avg_score: number } => typeof r.avg_score === 'number' && r.avg_score > 0)
        .map((r) => ({
          x: r.progress_percent,
          y: Math.round(r.avg_score),
          name: r.full_name ?? r.email ?? r.user_id,
        })),
    [reps],
  );

  if (data.length < 2) return null;

  return (
    <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
      <SectionHeader
        title="Score vs. progress"
        subtitle="Each dot is a rep — ideal cluster is top-right"
        icon={Target}
      />
      <div className="h-[240px]">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 8, right: 16, bottom: 16, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line2)" />
            <XAxis
              type="number" dataKey="x" domain={[0, 100]} name="Progress %"
              tick={{ fontSize: 10, fill: 'var(--t2)' }} tickLine={false}
              axisLine={{ stroke: 'var(--line2)', strokeOpacity: 0.6 }}
              label={{ value: 'Progress %', position: 'insideBottomRight', offset: -4, fontSize: 10, fill: 'var(--t3)' }}
            />
            <YAxis
              type="number" dataKey="y" domain={[0, 100]} name="Score"
              tick={{ fontSize: 10, fill: 'var(--t2)' }} tickLine={false}
              axisLine={{ stroke: 'var(--line2)', strokeOpacity: 0.6 }} width={28}
            />
            <ZAxis range={[48, 48]} />
            <ReferenceLine x={75} stroke="rgba(255,255,255,0.1)" strokeDasharray="4 4" />
            <ReferenceLine y={75} stroke="rgba(255,255,255,0.1)" strokeDasharray="4 4" />
            <Tooltip wrapperStyle={{ background: 'transparent', border: 'none', boxShadow: 'none', padding: 0 }} content={<ScatterTooltip />} />
            <Scatter data={data} fill="#3b82f6" fillOpacity={0.7} />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-[11px] text-[color:var(--t2)]">Dashed lines = 75% threshold. Top-right = high performers.</p>
    </div>
  );
}

// ─── Rep activity recency buckets ─────────────────────────────────────────────

function RepActivityBuckets({ reps }: { reps: RepRow[] }) {
  const buckets = useMemo(() => {
    const now = Date.now();
    const b = [
      { label: 'Today', count: 0, fill: '#22c55e' },
      { label: '2–7d', count: 0, fill: '#3b82f6' },
      { label: '8–14d', count: 0, fill: '#f59e0b' },
      { label: '15–30d', count: 0, fill: '#ef4444' },
      { label: '30d+', count: 0, fill: '#64748b' },
    ];
    for (const r of reps) {
      if (!r.last_active_at) { b[4]!.count += 1; continue; }
      const t = new Date(r.last_active_at).getTime();
      if (!Number.isFinite(t)) { b[4]!.count += 1; continue; }
      const days = (now - t) / (86400 * 1000);
      if (days < 1) b[0]!.count += 1;
      else if (days <= 7) b[1]!.count += 1;
      else if (days <= 14) b[2]!.count += 1;
      else if (days <= 30) b[3]!.count += 1;
      else b[4]!.count += 1;
    }
    return b;
  }, [reps]);

  if (reps.length === 0) return null;

  return (
    <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
      <SectionHeader
        title="Rep activity recency"
        subtitle="When reps were last active in training"
        icon={Clock3}
      />
      <div className="h-[220px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={buckets} margin={{ top: 4, right: 4, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line2)" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--t2)' }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fontSize: 11, fill: 'var(--t2)' }} tickLine={false} axisLine={false} allowDecimals={false} width={24} />
            <Tooltip
              cursor={{ fill: 'rgba(255,255,255,0.05)' }}
              wrapperStyle={{ background: 'transparent', border: 'none', boxShadow: 'none', padding: 0 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                return (
                  <div className="rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-2 text-[12px] shadow-xl">
                    <p className="font-semibold text-[color:var(--t1)]">{payload[0]?.payload?.label as string}</p>
                    <p className="text-[color:var(--t2)]">{payload[0]?.value as number} reps</p>
                  </div>
                );
              }}
            />
            <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={56}>
              {buckets.map((b) => <Cell key={b.label} fill={b.fill} fillOpacity={0.85} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// ─── Top performers panel ─────────────────────────────────────────────────────

function TopPerformersPanel({ reps }: { reps: RepRow[] }) {
  const top = useMemo(
    () =>
      reps
        .filter((r): r is RepRow & { avg_score: number } => typeof r.avg_score === 'number')
        .sort((a, b) => b.avg_score - a.avg_score || b.progress_percent - a.progress_percent)
        .slice(0, 8),
    [reps],
  );
  if (top.length === 0) return null;

  return (
    <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
      <SectionHeader title="Top performers" subtitle="Highest scoring reps in the program" icon={Star} />
      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-[12px]">
          <thead>
            <tr className="border-b border-[color:var(--line2)] text-[color:var(--t2)]">
              <th className="px-2 py-2 font-medium">#</th>
              <th className="px-2 py-2 font-medium">Rep</th>
              <th className="px-2 py-2 font-medium">Score</th>
              <th className="px-2 py-2 font-medium">Progress</th>
              <th className="px-2 py-2 font-medium">Last active</th>
            </tr>
          </thead>
          <tbody>
            {top.map((r, i) => (
              <tr key={r.user_id} className="border-b border-[color:color-mix(in_oklab,white_8%,transparent)] text-[color:var(--t1)]">
                <td className="px-2 py-2">
                  <span className={cn(
                    'inline-flex size-5 items-center justify-center rounded-full text-[10px] font-bold',
                    i === 0 ? 'bg-amber-400/20 text-amber-400' :
                    i === 1 ? 'bg-slate-300/20 text-slate-300' :
                    i === 2 ? 'bg-orange-400/20 text-orange-400' :
                    'bg-[color:var(--s3)] text-[color:var(--t3)]',
                  )}>
                    {i + 1}
                  </span>
                </td>
                <td className="px-2 py-2 font-medium">{r.full_name ?? r.email ?? r.user_id}</td>
                <td className="px-2 py-2">
                  <span className="font-semibold tabular-nums text-emerald-400">{Math.round(r.avg_score)}</span>
                </td>
                <td className="px-2 py-2">
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[color:var(--s3)]">
                      <div className="h-full rounded-full bg-[color:var(--blue)]" style={{ width: `${r.progress_percent}%` }} />
                    </div>
                    <span className="tabular-nums text-[color:var(--t2)]">{r.progress_percent}%</span>
                  </div>
                </td>
                <td className="px-2 py-2 text-[color:var(--t2)]">{formatShortDate(r.last_active_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Coaching attention panel ─────────────────────────────────────────────────

function AttentionRepsPanel({ reps }: { reps: RepRow[] }) {
  const ranked = useMemo(
    () => [...reps].sort((a, b) => attentionSortKey(b) - attentionSortKey(a)).slice(0, 8),
    [reps],
  );
  if (reps.length === 0) return null;

  return (
    <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
      <SectionHeader
        title="Coaching attention"
        subtitle="Stale activity and low progress — top 8 to review"
        icon={AlertTriangle}
      />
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
            {ranked.map((r) => {
              const progressColor =
                r.progress_percent < 25 ? '#ef4444' :
                r.progress_percent < 60 ? '#f59e0b' :
                '#3b82f6';
              return (
                <tr key={r.user_id} className="border-b border-[color:color-mix(in_oklab,white_8%,transparent)] text-[color:var(--t1)]">
                  <td className="px-2 py-2 font-medium">{r.full_name ?? r.email ?? r.user_id}</td>
                  <td className="px-2 py-2">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[color:var(--s3)]">
                        <div className="h-full rounded-full" style={{ width: `${r.progress_percent}%`, backgroundColor: progressColor }} />
                      </div>
                      <span className="tabular-nums">{r.progress_percent}%</span>
                    </div>
                  </td>
                  <td className="px-2 py-2 tabular-nums">{typeof r.avg_score === 'number' ? Math.round(r.avg_score) : '—'}</td>
                  <td className="px-2 py-2 text-[color:var(--t2)]">{formatShortDate(r.last_active_at)}</td>
                  <td className="px-2 py-2 capitalize text-[color:var(--t2)]">{r.enrollment_status.replace(/_/g, ' ')}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[11px] text-[color:var(--t2)]">Tip: pair with 1:1 coaching when progress is flat and last active &gt; 7 days.</p>
    </div>
  );
}

// ─── Progress distribution chart ──────────────────────────────────────────────

function ProgressDistributionChart({ reps }: { reps: RepRow[] }) {
  const buckets = useMemo(() => {
    const b = [
      { label: '0–24%', min: 0, max: 24, count: 0, fill: '#ef4444' },
      { label: '25–49%', min: 25, max: 49, count: 0, fill: '#f59e0b' },
      { label: '50–74%', min: 50, max: 74, count: 0, fill: '#3b82f6' },
      { label: '75–100%', min: 75, max: 100, count: 0, fill: '#22c55e' },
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
      <SectionHeader
        title="Rep progress distribution"
        subtitle="How far along enrolled reps are in the program"
        icon={GraduationCap}
      />
      <div className="h-[220px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={buckets} margin={{ top: 4, right: 4, left: 0, bottom: 4 }}>
            <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--t2)' }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fontSize: 11, fill: 'var(--t2)' }} tickLine={false} axisLine={false} allowDecimals={false} width={24} />
            <Tooltip
              cursor={{ fill: 'rgba(255,255,255,0.05)' }}
              wrapperStyle={{ background: 'transparent', border: 'none', boxShadow: 'none', padding: 0 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                return (
                  <div className="rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-2 text-[12px] shadow-xl">
                    <p className="text-[color:var(--t2)]">{payload[0]?.payload?.label as string}</p>
                    <p className="font-semibold text-[color:var(--t1)]">{payload[0]?.value as number} reps</p>
                  </div>
                );
              }}
            />
            <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={64}>
              {buckets.map((b) => <Cell key={b.label} fill={b.fill} fillOpacity={0.85} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// ─── Completion lift chart ────────────────────────────────────────────────────

function CompletionLiftChart({ completion }: { completion: { date: string; completion_pct: number }[] }) {
  const deltas = useMemo(() => {
    if (completion.length < 2) return [];
    return completion.slice(1).map((pt, i) => ({
      date: String(pt.date).slice(5),
      lift: Math.round((pt.completion_pct ?? 0) - (completion[i]?.completion_pct ?? 0)),
    }));
  }, [completion]);

  if (deltas.length === 0) return null;

  return (
    <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
      <SectionHeader
        title="Day-over-day completion lift"
        subtitle="Change in team completion % vs previous point"
        icon={TrendingUp}
      />
      <div className="h-[220px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={deltas} margin={{ top: 4, right: 4, left: 0, bottom: 4 }}>
            <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="date" tick={{ fontSize: 10, fill: 'var(--t2)' }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fontSize: 11, fill: 'var(--t2)' }} tickLine={false} axisLine={false} width={28} />
            <ReferenceLine y={0} stroke="var(--line2)" strokeWidth={1} />
            <Tooltip
              cursor={{ fill: 'rgba(255,255,255,0.05)' }}
              wrapperStyle={{ background: 'transparent', border: 'none', boxShadow: 'none', padding: 0 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const v = payload[0]?.value as number;
                return (
                  <div className="rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-2 text-[12px] shadow-xl">
                    <p className="text-[color:var(--t2)]">{payload[0]?.payload?.date as string}</p>
                    <p className="font-semibold" style={{ color: v >= 0 ? '#22c55e' : '#ef4444' }}>
                      {v >= 0 ? '+' : ''}{v}%
                    </p>
                  </div>
                );
              }}
            />
            <Bar dataKey="lift" radius={[4, 4, 0, 0]} maxBarSize={32}>
              {deltas.map((d, i) => <Cell key={i} fill={d.lift >= 0 ? '#22c55e' : '#ef4444'} fillOpacity={0.85} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// ─── Module performance matrix (composed bar + line) ─────────────────────────

function ModulePerformanceMatrix({ rows }: { rows: ThroughputRow[] }) {
  const data = rows.slice(0, 8);
  if (data.length === 0) return null;
  return (
    <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
      <SectionHeader
        title="Module performance matrix"
        subtitle="Start rate (bars) vs. pass rate (line) — gaps reveal difficult modules"
        icon={Activity}
      />
      <div className="h-[240px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 4, right: 16, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line2)" vertical={false} />
            <XAxis
              dataKey="title" tick={{ fontSize: 10, fill: 'var(--t2)' }} tickLine={false}
              axisLine={false} tickFormatter={(v) => String(v).slice(0, 9)}
            />
            <YAxis tick={{ fontSize: 10, fill: 'var(--t2)' }} tickLine={false} axisLine={false} domain={[0, 100]} width={28} />
            <ReferenceLine y={75} stroke="rgba(255,255,255,0.08)" strokeDasharray="4 4" />
            <Tooltip
              cursor={false}
              wrapperStyle={{ background: 'transparent', border: 'none', boxShadow: 'none', padding: 0 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0]?.payload as ThroughputRow;
                return (
                  <div className="rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5 text-[12px] shadow-xl">
                    <p className="mb-1.5 font-semibold text-[color:var(--t1)]">{d?.title}</p>
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className="size-2 rounded-full bg-blue-400" />
                        <span className="text-[color:var(--t2)]">Start rate: <span className="font-medium text-[color:var(--t1)]">{d?.startRate}%</span></span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="size-2 rounded-full bg-emerald-400" />
                        <span className="text-[color:var(--t2)]">Pass rate: <span className="font-medium text-[color:var(--t1)]">{d?.passRate}%</span></span>
                      </div>
                    </div>
                  </div>
                );
              }}
            />
            <Bar dataKey="startRate" fill="#3b82f6" fillOpacity={0.65} radius={[4, 4, 0, 0]} maxBarSize={40} name="Start rate" />
            <Line
              type="monotone" dataKey="passRate" stroke="#22c55e" strokeWidth={2.5}
              dot={{ fill: '#22c55e', r: 3, strokeWidth: 0 }}
              activeDot={{ r: 5, fill: '#22c55e', strokeWidth: 2, stroke: 'var(--s1)' }}
              name="Pass rate"
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-3 flex gap-5">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm bg-blue-500/65" />
          <span className="text-[11px] text-[color:var(--t2)]">Start rate</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="block h-0.5 w-4 rounded bg-emerald-500" />
          <span className="text-[11px] text-[color:var(--t2)]">Pass rate</span>
        </div>
      </div>
    </div>
  );
}

// ─── Module score leaderboard (horizontal bar) ────────────────────────────────

function ModuleScoreLeaderboard({ rows }: { rows: ThroughputRow[] }) {
  const ranked = useMemo(
    () => rows.filter((r) => r.avgScore > 0).sort((a, b) => b.avgScore - a.avgScore).slice(0, 8),
    [rows],
  );
  if (ranked.length === 0) return null;
  return (
    <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
      <SectionHeader
        title="Module score leaderboard"
        subtitle="Avg rep score per module — highest to lowest"
        icon={Star}
      />
      <div className="h-[240px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={ranked} layout="vertical" margin={{ top: 4, right: 36, left: 4, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line2)" horizontal={false} />
            <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10, fill: 'var(--t2)' }} tickLine={false} axisLine={false} />
            <YAxis
              type="category" dataKey="title"
              tick={{ fontSize: 10, fill: 'var(--t2)' }} tickLine={false} axisLine={false}
              width={82} tickFormatter={(v) => String(v).slice(0, 12)}
            />
            <ReferenceLine x={75} stroke="rgba(255,255,255,0.08)" strokeDasharray="4 4" />
            <Tooltip
              cursor={{ fill: 'rgba(255,255,255,0.04)' }}
              wrapperStyle={{ background: 'transparent', border: 'none', boxShadow: 'none', padding: 0 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0]?.payload as ThroughputRow;
                const color = (d?.avgScore ?? 0) >= 75 ? '#22c55e' : (d?.avgScore ?? 0) >= 50 ? '#60a5fa' : '#f59e0b';
                return (
                  <div className="rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-2 text-[12px] shadow-xl">
                    <p className="font-semibold text-[color:var(--t1)]">{d?.title}</p>
                    <p className="text-[color:var(--t2)]">Avg score: <span className="font-medium" style={{ color }}>{d?.avgScore}</span></p>
                  </div>
                );
              }}
            />
            <Bar dataKey="avgScore" radius={[0, 4, 4, 0]} maxBarSize={22}>
              {ranked.map((r) => (
                <Cell
                  key={r.id}
                  fill={r.avgScore >= 75 ? '#22c55e' : r.avgScore >= 50 ? '#3b82f6' : '#f59e0b'}
                  fillOpacity={0.85}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// ─── Module pass / fail stacked chart ────────────────────────────────────────

type PassFailDatum = { name: string; passed: number; failed: number; notStarted: number };

function ModulePassFailStack({ rows }: { rows: ThroughputRow[] }) {
  const data = useMemo(
    () =>
      rows
        .filter((r) => r.started > 0)
        .slice(0, 8)
        .map((r): PassFailDatum => ({
          name: r.title,
          passed: r.passed,
          failed: r.started - r.passed,
          notStarted: r.assigned - r.started,
        })),
    [rows],
  );
  if (data.length === 0) return null;
  return (
    <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
      <SectionHeader
        title="Module pass / fail breakdown"
        subtitle="Outcome composition per module — passed, failed, and not started"
        icon={UserCheck}
      />
      <div className="h-[240px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 4, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line2)" vertical={false} />
            <XAxis
              dataKey="name" tick={{ fontSize: 10, fill: 'var(--t2)' }} tickLine={false}
              axisLine={false} tickFormatter={(v) => String(v).slice(0, 9)}
            />
            <YAxis tick={{ fontSize: 10, fill: 'var(--t2)' }} tickLine={false} axisLine={false} allowDecimals={false} width={24} />
            <Tooltip
              cursor={{ fill: 'rgba(255,255,255,0.04)' }}
              wrapperStyle={{ background: 'transparent', border: 'none', boxShadow: 'none', padding: 0 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0]?.payload as PassFailDatum;
                return (
                  <div className="rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5 text-[12px] shadow-xl">
                    <p className="mb-1.5 font-semibold text-[color:var(--t1)]">{d.name}</p>
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-emerald-500" /><span className="text-[color:var(--t2)]">Passed: <span className="font-medium text-[color:var(--t1)]">{d.passed}</span></span></div>
                      <div className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-red-500" /><span className="text-[color:var(--t2)]">Failed: <span className="font-medium text-[color:var(--t1)]">{d.failed}</span></span></div>
                      <div className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-slate-500" /><span className="text-[color:var(--t2)]">Not started: <span className="font-medium text-[color:var(--t1)]">{d.notStarted}</span></span></div>
                    </div>
                  </div>
                );
              }}
            />
            <Bar dataKey="passed" stackId="s" fill="#22c55e" fillOpacity={0.85} name="Passed" />
            <Bar dataKey="failed" stackId="s" fill="#ef4444" fillOpacity={0.85} name="Failed" />
            <Bar dataKey="notStarted" stackId="s" fill="#475569" fillOpacity={0.6} radius={[4, 4, 0, 0]} name="Not started" />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-3 flex gap-5">
        <div className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-emerald-500/85" /><span className="text-[11px] text-[color:var(--t2)]">Passed</span></div>
        <div className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-red-500/85" /><span className="text-[11px] text-[color:var(--t2)]">Failed</span></div>
        <div className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-slate-500/60" /><span className="text-[11px] text-[color:var(--t2)]">Not started</span></div>
      </div>
    </div>
  );
}

// ─── Enrollment status breakdown (horizontal bar) ─────────────────────────────

function EnrollmentStatusChart({ reps }: { reps: RepRow[] }) {
  const data = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of reps) {
      const s = (r.enrollment_status || 'unknown').replace(/_/g, ' ');
      counts[s] = (counts[s] || 0) + 1;
    }
    const colors: Record<string, string> = {
      'enrolled': '#3b82f6',
      'in progress': '#60a5fa',
      'completed': '#22c55e',
      'graduated': '#a855f7',
      'not started': '#64748b',
    };
    return Object.entries(counts)
      .map(([name, value]) => ({
        name: name.charAt(0).toUpperCase() + name.slice(1),
        value,
        fill: colors[name] ?? '#64748b',
      }))
      .sort((a, b) => b.value - a.value);
  }, [reps]);

  if (data.length === 0) return null;

  return (
    <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
      <SectionHeader
        title="Enrollment status breakdown"
        subtitle="Rep count by program stage"
        icon={Users}
      />
      <div className="h-[220px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 36, left: 4, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line2)" horizontal={false} />
            <XAxis type="number" tick={{ fontSize: 10, fill: 'var(--t2)' }} tickLine={false} axisLine={false} allowDecimals={false} />
            <YAxis
              type="category" dataKey="name"
              tick={{ fontSize: 11, fill: 'var(--t2)' }} tickLine={false} axisLine={false} width={80}
            />
            <Tooltip
              cursor={{ fill: 'rgba(255,255,255,0.04)' }}
              wrapperStyle={{ background: 'transparent', border: 'none', boxShadow: 'none', padding: 0 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                return (
                  <div className="rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-2 text-[12px] shadow-xl">
                    <p className="text-[color:var(--t2)]">{payload[0]?.payload?.name as string}</p>
                    <p className="font-semibold text-[color:var(--t1)]">{payload[0]?.value as number} reps</p>
                  </div>
                );
              }}
            />
            <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={24}>
              {data.map((d) => <Cell key={d.name} fill={d.fill} fillOpacity={0.85} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function LearningAnalyticsClient() {
  const [rangeDays, setRangeDays] = useState<7 | 30 | 90>(30);
  const [mode, setMode] = useState<'top' | 'bottom'>('top');
  const [drilldown, setDrilldown] = useState<{ title: string; rows: DrilldownRow[] } | null>(null);

  const dashboardQuery = useQuery({ queryKey: ['analytics-dashboard'], queryFn: loadEnhancedDashboard, staleTime: 60_000 });
  const progressQuery = useQuery({ queryKey: ['analytics-progress'], queryFn: loadHatchAdminProgress, staleTime: 30_000 });
  const teamQuery = useQuery({ queryKey: ['analytics-team', rangeDays], queryFn: () => loadTeamAnalytics(rangeDays), staleTime: 30_000 });
  const dashboard = dashboardQuery.data;
  const progress = progressQuery.data;
  const team = teamQuery.data;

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
      { name: 'Passed', value: c.passed, fill: '#22c55e' },
      { name: 'In progress', value: c.in_progress, fill: '#3b82f6' },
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
  const completionDeltaVal = completionDelta(completion);

  const pipelineStages = useMemo((): PipelineDatum[] => {
    if (!teamStats) {
      return [
        { name: 'Enrolled', value: 0, fill: '#3b82f6' },
        { name: 'In progress', value: 0, fill: '#60a5fa' },
        { name: 'Completed', value: 0, fill: '#22c55e' },
        { name: 'Graduated', value: 0, fill: '#a855f7' },
      ];
    }
    return [
      { name: 'Enrolled', value: teamStats.total_enrolled, fill: '#3b82f6' },
      { name: 'In progress', value: teamStats.in_progress, fill: '#60a5fa' },
      { name: 'Completed', value: teamStats.completed, fill: '#22c55e' },
      { name: 'Graduated', value: teamStats.graduated, fill: '#a855f7' },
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
      module: r.title, assigned: r.assigned, started: r.started,
      start_rate_pct: r.startRate, passed: r.passed, pass_rate_pct: r.passRate,
      avg_score: r.avgScore || '',
    }))), 'modules');
    utils.book_append_sheet(wb, utils.json_to_sheet(reps.map((r) => ({
      rep_name: r.full_name ?? r.email ?? r.user_id,
      team: teamName(r),
      progress_percent: r.progress_percent,
      avg_score: r.avg_score ?? '',
      last_active_at: r.last_active_at ?? '',
    }))), 'reps');
    writeFileXLSX(wb, `analytics-report-${rangeDays}d.xlsx`);
  };

  const hasAnalyticsData =
    Boolean(dashboard) ||
    reps.length > 0 ||
    heatmap.length > 0 ||
    completion.length > 0;
  const isAnalyticsLoading =
    !hasAnalyticsData && (dashboardQuery.isPending || progressQuery.isPending || teamQuery.isPending);
  const analyticsError = dashboardQuery.error || progressQuery.error || teamQuery.error;
  const noData = !isAnalyticsLoading && !analyticsError && reps.length === 0 && heatmap.length === 0;

  if (isAnalyticsLoading) {
    return (
      <ProtectedRoute>
        <AppShell enterpriseFrame>
          <div className={cn('flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
            <RouteMorphLoading label="Loading analytics" variant="embedded" />
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <AppShell enterpriseFrame>
        <div className={cn('flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
          <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>

            {/* ── Header ── */}
            <header className="flex flex-col gap-3 border-b border-[color:var(--line2)] pb-6">
              <div className="flex items-center gap-1.5 text-[11px] text-[color:var(--t2)]">
                <span>Analytics</span>
                <ChevronRight className="size-3" />
                <span className="text-[color:var(--t1)]">Command Center</span>
              </div>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h1 className="text-[clamp(1.5rem,3vw,1.875rem)] font-bold tracking-[-0.04em] text-[color:var(--t1)]">
                    Analytics Command Center
                  </h1>
                  <p className="mt-1 max-w-[62ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
                    Live training performance across your organization.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button" onClick={exportWorkbook}
                    className="inline-flex items-center gap-1.5 rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-[12px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
                  >
                    <Download className="size-3.5" /> Export
                  </button>
                  <div className="inline-flex items-center rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-1">
                    {RANGES.map((r) => (
                      <button
                        key={r.id} type="button" onClick={() => setRangeDays(r.id)}
                        className={cn(
                          'rounded-[8px] px-3 py-1.5 text-[12px] font-semibold transition-colors',
                          rangeDays === r.id ? 'bg-[color:var(--blue)] text-white' : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                        )}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </header>

            {/* ── No-data state ── */}
            {noData ? (
              <section className={cn(ENTERPRISE_SURFACE_PANEL, 'mt-6 p-10 text-center')}>
                <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-[color:var(--s3)]">
                  <Activity className="size-6 text-[color:var(--t2)]" />
                </div>
                <h2 className="text-[16px] font-semibold text-[color:var(--t1)]">No analytics data yet</h2>
                <p className="mt-2 text-[13px] text-[color:var(--t2)]">Invite reps and assign modules to populate this dashboard.</p>
                <div className="mt-5 flex justify-center gap-2">
                  <Link href="/hatch/admin/invite" className="rounded-[8px] bg-[color:var(--blue)] px-4 py-2 text-[12px] font-semibold text-white">
                    Invite reps
                  </Link>
                  <Link href="/library" className="rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-2 text-[12px] font-semibold text-[color:var(--t1)]">
                    Assign modules
                  </Link>
                </div>
              </section>
            ) : null}

            {/* ── KPI Row 1 ── */}
            <section className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <KpiCard title="Total reps" value={String(reps.length)} subtitle="tracked in workspace" icon={Users} />
              <KpiCard
                title="Recently active" value={String(recentActive)} subtitle="last 7 days"
                icon={Clock3}
                trend={recentActive > reps.length / 2 ? 'up' : 'down'}
                trendLabel={reps.length > 0 ? `${Math.round((recentActive / Math.max(1, reps.length)) * 100)}% of team` : undefined}
              />
              <KpiCard
                title="Modules published"
                value={String(dashboard?.course_summary?.module_count ?? team?.modules_published ?? 0)}
                subtitle="in library" icon={BookOpen}
              />
              <KpiCard
                title="Completion trend"
                value={`${completionDeltaVal >= 0 ? '+' : ''}${completionDeltaVal}%`}
                subtitle={`vs prior window (${rangeDays}D)`}
                icon={TrendingUp}
                trend={completionDeltaVal > 0 ? 'up' : completionDeltaVal < 0 ? 'down' : 'neutral'}
                trendLabel={completionDeltaVal !== 0 ? `${rangeDays}D window` : undefined}
              />
            </section>

            {!noData ? (
              <section className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <KpiCard
                  title="Avg progress"
                  value={`${Math.round(teamStats?.avg_progress_percent ?? 0)}%`}
                  subtitle="team-wide" icon={Target}
                  trend={(teamStats?.avg_progress_percent ?? 0) > 50 ? 'up' : 'down'}
                />
                <KpiCard
                  title="Pass rate"
                  value={`${attemptMetrics.passRate}%`}
                  subtitle={attemptMetrics.started ? `${attemptMetrics.passed}/${attemptMetrics.started} attempts` : 'no graded attempts yet'}
                  icon={UserCheck}
                  trend={attemptMetrics.passRate >= 75 ? 'up' : attemptMetrics.passRate >= 50 ? 'neutral' : 'down'}
                />
                <KpiCard
                  title="At-risk reps" value={String(staleRepCount)}
                  subtitle="stale 14d+ or never active" icon={AlertTriangle}
                  trend={staleRepCount === 0 ? 'up' : staleRepCount > reps.length / 3 ? 'down' : 'neutral'}
                />
                <KpiCard
                  title="Avg rep score"
                  value={avgRepScoreDisp !== null ? String(avgRepScoreDisp) : '—'}
                  subtitle={avgRepScoreDisp !== null ? 'across scored reps' : 'no score data yet'}
                  icon={GraduationCap}
                  trend={avgRepScoreDisp !== null ? (avgRepScoreDisp >= 75 ? 'up' : avgRepScoreDisp >= 50 ? 'neutral' : 'down') : undefined}
                />
              </section>
            ) : null}

            {!noData ? (
              <section className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <KpiCard title="Invites sent" value={String(dashboard?.invited_count ?? 0)} subtitle="workspace invites" icon={Send} />
                <KpiCard
                  title="Active modules" value={String(modulesWithActivity)}
                  subtitle={`of ${dashboard?.course_summary?.module_count ?? team?.modules_published ?? 0} published`} icon={Layers3}
                />
                <KpiCard
                  title="Completed reps"
                  value={String(teamStats?.completed ?? progress?.total_completed ?? 0)}
                  subtitle={`${teamStats?.graduated ?? progress?.total_graduated ?? 0} graduated`}
                  icon={Activity}
                />
                <KpiCard title="Failed attempts" value={String(attemptMetrics.failed)} subtitle="in selected range" icon={AlertTriangle} />
              </section>
            ) : null}

            {/* ── Program snapshot + Team velocity ── */}
            {!noData && dashboard ? (
              <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-12">
                <div className="xl:col-span-7">
                  <ProgramSnapshotPanel
                    organizationName={dashboard.organization_name}
                    courseTitle={dashboard.course_summary?.title ?? null}
                    courseStatus={dashboard.course_summary?.status ?? null}
                    invitedCount={dashboard.invited_count}
                    setupCompleted={dashboard.setup_completed}
                    hasDna={dashboard.has_company_dna}
                  />
                </div>
                <div className="xl:col-span-5">
                  <TeamVelocityPanel
                    completionPct={Math.round(teamStats?.avg_progress_percent ?? 0)}
                    passRate={attemptMetrics.passRate}
                    pipelineStages={pipelineStages}
                  />
                </div>
              </div>
            ) : null}

            {/* ── Completion trend + Status donut ── */}
            <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-12">
              <section className="xl:col-span-8">
                <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
                  <SectionHeader
                    title="Completion trend over time"
                    subtitle={`Team completion % over the last ${rangeDays} days`}
                    icon={TrendingUp}
                  />
                  <div className="h-[240px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={completion} margin={{ top: 4, right: 4, left: 0, bottom: 4 }}>
                        <defs>
                          <linearGradient id="completionGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.22} />
                            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" vertical={false} />
                        <XAxis
                          dataKey="date" tick={{ fontSize: 10, fill: 'var(--t2)' }} tickLine={false}
                          axisLine={false} tickFormatter={(d) => String(d).slice(5)}
                        />
                        <YAxis tick={{ fontSize: 10, fill: 'var(--t2)' }} tickLine={false} axisLine={false} domain={[0, 100]} width={28} />
                        <ReferenceLine y={50} stroke="rgba(255,255,255,0.08)" strokeDasharray="4 4" />
                        <Tooltip
                          wrapperStyle={{ background: 'transparent', border: 'none', boxShadow: 'none', padding: 0 }}
                          content={({ active, payload, label }) => {
                            if (!active || !payload?.length) return null;
                            return (
                              <div className="rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-[12px] shadow-xl">
                                <p className="text-[color:var(--t2)]">{label as string}</p>
                                <p className="font-semibold text-[color:var(--t1)]">{Math.round(payload[0]?.value as number)}% completion</p>
                              </div>
                            );
                          }}
                        />
                        <Area
                          type="monotone" dataKey="completion_pct"
                          stroke="#3b82f6" fill="url(#completionGrad)" strokeWidth={2.5}
                          dot={false}
                          activeDot={{ r: 4, fill: '#3b82f6', strokeWidth: 2, stroke: 'var(--s1)' }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </section>
              <section className="xl:col-span-4">
                <ModuleStatusDonut data={statusMix} />
              </section>
            </div>

            {/* ── Module throughput + Score distribution ── */}
            <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
              <section>
                <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
                  <SectionHeader
                    title="Module throughput"
                    subtitle="Start rate per module — click a bar to drilldown"
                    icon={Layers3}
                    action={
                      <div className="inline-flex rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-0.5 text-[11px]">
                        <button type="button" onClick={() => setMode('top')} className={cn('rounded-[6px] px-2.5 py-1 font-semibold transition-colors', mode === 'top' ? 'bg-[color:var(--blue)] text-white' : 'text-[color:var(--t2)]')}>Top</button>
                        <button type="button" onClick={() => setMode('bottom')} className={cn('rounded-[6px] px-2.5 py-1 font-semibold transition-colors', mode === 'bottom' ? 'bg-[color:var(--blue)] text-white' : 'text-[color:var(--t2)]')}>Bottom</button>
                      </div>
                    }
                  />
                  <div className="h-[240px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartRows} margin={{ top: 4, right: 4, left: 0, bottom: 4 }}>
                        <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="title" tick={{ fontSize: 10, fill: 'var(--t2)' }} tickLine={false} axisLine={false} tickFormatter={(v) => String(v).slice(0, 10)} />
                        <YAxis tick={{ fontSize: 10, fill: 'var(--t2)' }} tickLine={false} axisLine={false} domain={[0, 100]} width={28} />
                        <ReferenceLine y={75} stroke="rgba(255,255,255,0.1)" strokeDasharray="4 4" />
                        <Tooltip
                          cursor={false}
                          wrapperStyle={{ background: 'transparent', border: 'none', boxShadow: 'none', padding: 0 }}
                          content={({ active, payload }) => {
                            if (!active || !payload?.length) return null;
                            const d = payload[0]?.payload as ThroughputRow;
                            return (
                              <div className="rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5 text-[12px] shadow-xl">
                                <p className="mb-1.5 font-semibold text-[color:var(--t1)]">{d?.title}</p>
                                <p className="text-[color:var(--t2)]">Start rate: <span className="font-medium text-[color:var(--t1)]">{d?.startRate}%</span></p>
                                <p className="text-[color:var(--t2)]">Pass rate: <span className="font-medium text-[color:var(--t1)]">{d?.passRate}%</span></p>
                                <p className="text-[color:var(--t2)]">Avg score: <span className="font-medium text-[color:var(--t1)]">{d?.avgScore || '—'}</span></p>
                              </div>
                            );
                          }}
                        />
                        <Bar
                          dataKey="startRate" fill="#60a5fa" fillOpacity={0.85}
                          radius={[6, 6, 0, 0]} maxBarSize={48} style={{ cursor: 'pointer' }}
                          onClick={(p: ThroughputRow) => {
                            const drows = heatmap.filter((c) => c.module_id === p.id).map((c) => {
                              const rep = repsById.get(c.user_id);
                              return { repName: c.rep_name, teamName: rep ? teamName(rep) : 'Unassigned', status: c.status, score: c.score };
                            });
                            setDrilldown({ title: `Rep detail · ${p.title}`, rows: drows });
                          }}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </section>

              <section>
                <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 pb-5 pt-6')}>
                  <SectionHeader
                    title="Team score distribution"
                    subtitle="How rep scores cluster — click to inspect"
                    icon={GraduationCap}
                  />
                  <div className="h-[240px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={scoreDist} margin={{ top: 4, right: 4, left: 0, bottom: 4 }}>
                        <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="bucket" tick={{ fontSize: 10, fill: 'var(--t2)' }} tickLine={false} axisLine={false} />
                        <YAxis tick={{ fontSize: 10, fill: 'var(--t2)' }} tickLine={false} axisLine={false} allowDecimals={false} width={24} />
                        <ReferenceLine y={0} stroke="var(--line2)" />
                        <Tooltip
                          cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                          wrapperStyle={{ background: 'transparent', border: 'none', boxShadow: 'none', padding: 0 }}
                          content={({ active, payload }) => {
                            if (!active || !payload?.length) return null;
                            return (
                              <div className="rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-2 text-[12px] shadow-xl">
                                <p className="text-[color:var(--t2)]">Range: <span className="font-medium text-[color:var(--t1)]">{payload[0]?.payload?.bucket as string}</span></p>
                                <p className="font-semibold text-[color:var(--t1)]">{payload[0]?.value as number} reps</p>
                              </div>
                            );
                          }}
                        />
                        <Bar
                          dataKey="reps" fill="#3b82f6" fillOpacity={0.85}
                          radius={[6, 6, 0, 0]} maxBarSize={48} style={{ cursor: 'pointer' }}
                          onClick={(p: { bucket: string }) => {
                            const drows = heatmap.filter((c) => typeof c.score === 'number' && inBucket(c.score, p.bucket)).map((c) => {
                              const rep = repsById.get(c.user_id);
                              return { repName: c.rep_name, teamName: rep ? teamName(rep) : 'Unassigned', status: c.status, score: c.score };
                            });
                            setDrilldown({ title: `Rep detail · Score bucket ${p.bucket}`, rows: drows });
                          }}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </section>
            </div>

            {/* ── NEW: Score vs Progress + Rep Activity ── */}
            {!noData ? (
              <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
                <ScoreVsProgressScatter reps={reps} />
                <RepActivityBuckets reps={reps} />
              </div>
            ) : null}

            {/* ── Module performance matrix + Score leaderboard ── */}
            {!noData && rows.length > 0 ? (
              <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
                <ModulePerformanceMatrix rows={rows} />
                <ModuleScoreLeaderboard rows={rows} />
              </div>
            ) : null}

            {/* ── Module pass/fail stack + Enrollment status ── */}
            {!noData ? (
              <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-12">
                <div className="xl:col-span-7">
                  <ModulePassFailStack rows={rows} />
                </div>
                <div className="xl:col-span-5">
                  <EnrollmentStatusChart reps={reps} />
                </div>
              </div>
            ) : null}

            {/* ── Progress distribution + Completion lift ── */}
            {!noData ? (
              <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
                <ProgressDistributionChart reps={reps} />
                <CompletionLiftChart completion={completion} />
              </div>
            ) : null}

            {/* ── Top performers + Coaching attention ── */}
            {!noData && reps.length > 0 ? (
              <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
                <TopPerformersPanel reps={reps} />
                <AttentionRepsPanel reps={reps} />
              </div>
            ) : null}

            {/* ── Footer ── */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-5 py-4 text-[13px] text-[color:var(--t2)]">
              <span className="inline-flex items-center gap-2">
                <Activity className="size-4 text-[color:var(--blue)]" />
                Use the Team page for rep-level coaching views.
              </span>
              <div className="inline-flex items-center gap-3">
                <Link href="/team" className="inline-flex items-center gap-1 font-semibold text-[color:var(--blue)] hover:opacity-80">
                  <Users className="size-4" />Team practice
                </Link>
                <Link href="/analytics/skills" className="inline-flex items-center gap-1 font-semibold text-[color:var(--t1)] hover:text-[color:var(--blue)]">
                  <GraduationCap className="size-4" />Skill analytics
                </Link>
                <Link href="/library" className="inline-flex items-center gap-1 font-semibold text-[color:var(--t1)] hover:text-[color:var(--blue)]">
                  <Layers3 className="size-4" />Module library
                </Link>
              </div>
            </div>

          </div>
        </div>

        {/* ── Drilldown slide-over ── */}
        <AnimatePresence>
          {drilldown ? (
            <>
              <motion.div
                key="backdrop"
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="fixed inset-0 z-40 bg-black/50"
                onClick={() => setDrilldown(null)}
              />
              <motion.div
                key="panel"
                initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
                transition={{ type: 'spring', damping: 28, stiffness: 280 }}
                className="fixed right-0 top-0 z-50 flex h-full w-full max-w-[520px] flex-col border-l border-[color:var(--line2)] bg-[color:var(--s2)] shadow-2xl"
              >
                <div className="flex items-start justify-between border-b border-[color:var(--line2)] p-5">
                  <div>
                    <h3 className="text-[15px] font-semibold text-[color:var(--t1)]">{drilldown.title}</h3>
                    <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">{drilldown.rows.length} rep entries</p>
                  </div>
                  <button
                    type="button" onClick={() => setDrilldown(null)}
                    className="rounded-[8px] border border-[color:var(--line2)] p-1.5 text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]"
                  >
                    <X className="size-4" />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto p-4">
                  <table className="min-w-full text-left text-[12px]">
                    <thead>
                      <tr className="border-b border-[color:var(--line2)] text-[color:var(--t2)]">
                        <th className="px-2 py-2 font-medium">Rep</th>
                        <th className="px-2 py-2 font-medium">Team</th>
                        <th className="px-2 py-2 font-medium">Status</th>
                        <th className="px-2 py-2 font-medium">Score</th>
                      </tr>
                    </thead>
                    <tbody>
                      {drilldown.rows.map((r, i) => (
                        <tr key={`${r.repName}-${i}`} className="border-b border-[color:color-mix(in_oklab,white_8%,transparent)] text-[color:var(--t1)]">
                          <td className="px-2 py-2 font-medium">{r.repName}</td>
                          <td className="px-2 py-2 text-[color:var(--t2)]">{r.teamName}</td>
                          <td className="px-2 py-2">
                            <span className={cn(
                              'rounded-[5px] px-1.5 py-0.5 text-[11px] font-medium capitalize',
                              r.status === 'passed' ? 'bg-emerald-500/15 text-emerald-400' :
                              r.status === 'failed' ? 'bg-red-500/15 text-red-400' :
                              r.status === 'in_progress' ? 'bg-blue-500/15 text-blue-400' :
                              'bg-[color:var(--s3)] text-[color:var(--t3)]',
                            )}>
                              {r.status?.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td className="px-2 py-2 font-semibold tabular-nums">{r.score ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </motion.div>
            </>
          ) : null}
        </AnimatePresence>

      </AppShell>
    </ProtectedRoute>
  );
}
