'use client';

import { type ComponentType, useMemo } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  Clock3,
  Target,
  TrendingUp,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ENTERPRISE_SURFACE_PANEL } from '@/components/layout/enterprisePageChrome';
import type {
  HatchRepDetailedProgressPayload,
  HatchRepProgressRow,
  HatchTeamHeatmapCell,
} from '@/features/hatch-admin/api';
import type { RepSkillSessionRow } from '@/features/hatch-admin/api';
import { cn } from '@/lib/utils';

// ─── Types ────────────────────────────────────────────────────────────────────

type PanelProps = {
  title: string;
  subtitle?: string;
  icon?: ComponentType<{ className?: string }>;
  children: React.ReactNode;
  className?: string;
  compact?: boolean;
};

type EngagementSlice = { name: string; value: number; fill: string };
type StudyDay = { day: string; minutes: number };
type VelocityPoint = { label: string; value: number };
type TreemapNode = { name: string; size: number; fill: string };
type ProgressStackPoint = { label: string; done: number; active: number; stuck: number; pending: number };

const STUDY_TARGET_MINS = 20;
const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const HOUR_SLOTS = ['6a', '9a', '12p', '3p', '6p', '9p'];

const STATUS_COLORS = {
  done: '#22c55e',
  active: '#3b82f6',
  stuck: '#f59e0b',
  pending: '#64748b',
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function pct(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

function CompletionGauge({ value, compact = false }: { value: number; compact?: boolean }) {
  const normalized = pct(value);
  const width = compact ? 108 : 132;
  const height = compact ? 58 : 76;
  const stroke = compact ? 7 : 9;
  const radius = compact ? 40 : 50;
  const cx = width / 2;
  const cy = height - 6;
  const arcPath = `M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`;
  const arcLength = Math.PI * radius;
  const progressLength = (normalized / 100) * arcLength;

  return (
    <div className={cn('flex h-full w-full items-center justify-center', compact ? 'py-0.5' : 'py-1')}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className={cn('w-full', compact ? 'max-h-[58px] max-w-[148px]' : 'max-h-[88px] max-w-[200px]')}
        aria-hidden
      >
        <path
          d={arcPath}
          fill="none"
          stroke="var(--line2)"
          strokeWidth={stroke}
          strokeLinecap="round"
        />
        <path
          d={arcPath}
          fill="none"
          stroke="#22c55e"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${progressLength} ${arcLength}`}
        />
        <text
          x={cx}
          y={cy - radius * 0.42}
          textAnchor="middle"
          dominantBaseline="middle"
          fill="var(--t1)"
          fontSize={compact ? 14 : 22}
          fontWeight={700}
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {normalized}%
        </text>
      </svg>
    </div>
  );
}

function repDisplayName(rep: HatchRepProgressRow): string {
  return rep.full_name?.trim() || rep.email?.split('@')[0]?.trim() || 'Member';
}

function teamLabel(rep: HatchRepProgressRow): string {
  const r = rep as HatchRepProgressRow & { team_name?: string | null; team?: string | null };
  return r.team_name || r.team || 'Team';
}

function moduleStatusBucket(status: string): keyof typeof STATUS_COLORS {
  const s = status.toLowerCase();
  if (s === 'passed' || s === 'completed') return 'done';
  if (s === 'in_progress') return 'active';
  if (s === 'failed') return 'stuck';
  return 'pending';
}

function buildMemberEngagement(modules: HatchRepDetailedProgressPayload['modules']): EngagementSlice[] {
  const counts = { Active: 0, Pending: 0, Stuck: 0, Completed: 0 };
  for (const m of modules) {
    const bucket = moduleStatusBucket(m.status);
    if (bucket === 'done') counts.Completed += 1;
    else if (bucket === 'active') counts.Active += 1;
    else if (bucket === 'stuck') counts.Stuck += 1;
    else counts.Pending += 1;
  }
  return [
    { name: 'Active', value: counts.Active, fill: STATUS_COLORS.active },
    { name: 'Pending', value: counts.Pending, fill: STATUS_COLORS.pending },
    { name: 'Stuck', value: counts.Stuck, fill: STATUS_COLORS.stuck },
    { name: 'Completed', value: counts.Completed, fill: STATUS_COLORS.done },
  ].filter((x) => x.value > 0);
}

function buildTeamEngagement(reps: HatchRepProgressRow[]): EngagementSlice[] {
  const now = Date.now();
  let active = 0;
  let pending = 0;
  let slowing = 0;
  let completed = 0;

  for (const r of reps) {
    if (r.progress_percent >= 100 || r.enrollment_status === 'completed') {
      completed += 1;
      continue;
    }
    if (r.progress_percent === 0) {
      pending += 1;
      continue;
    }
    const last = r.last_active_at ? new Date(r.last_active_at).getTime() : NaN;
    const days = Number.isFinite(last) ? (now - last) / 86400000 : 999;
    if (days <= 7) active += 1;
    else slowing += 1;
  }

  return [
    { name: 'Active', value: active, fill: STATUS_COLORS.active },
    { name: 'Pending', value: pending, fill: STATUS_COLORS.pending },
    { name: 'Slowing', value: slowing, fill: STATUS_COLORS.stuck },
    { name: 'Completed', value: completed, fill: STATUS_COLORS.done },
  ].filter((x) => x.value > 0);
}

function buildStudyTimeFromSessions(sessions: RepSkillSessionRow[]): StudyDay[] {
  const byDay = new Map<number, number>();
  for (const s of sessions) {
    const t = new Date(s.date).getTime();
    if (!Number.isFinite(t)) continue;
    const dow = (new Date(t).getDay() + 6) % 7;
    byDay.set(dow, (byDay.get(dow) ?? 0) + 1);
  }
  return DAY_LABELS.map((day, i) => ({
    day,
    minutes: Math.min(60, (byDay.get(i) ?? 0) * 8),
  }));
}

function buildStudyTimeFromModules(modules: HatchRepDetailedProgressPayload['modules']): StudyDay[] {
  const totalSecs = modules.reduce((a, m) => a + (m.time_spent_seconds ?? 0), 0);
  const avgPerDay = totalSecs / (5 * 60);
  return DAY_LABELS.slice(0, 5).map((day, i) => ({
    day,
    minutes: Math.round(Math.max(0, avgPerDay * (0.7 + (i % 3) * 0.15))),
  }));
}

function buildVelocityFromSessions(sessions: RepSkillSessionRow[], progressPct: number): VelocityPoint[] {
  if (sessions.length === 0) {
    const steps = 7;
    return Array.from({ length: steps }, (_, i) => ({
      label: `W${i + 1}`,
      value: pct((progressPct / steps) * (i + 1)),
    }));
  }
  const sorted = [...sessions].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const chunk = Math.max(1, Math.ceil(sorted.length / 7));
  const out: VelocityPoint[] = [];
  for (let i = 0; i < sorted.length; i += chunk) {
    const slice = sorted.slice(i, i + chunk);
    const avg = slice.reduce((a, s) => a + s.score, 0) / slice.length;
    const d = new Date(slice[0]!.date);
    out.push({
      label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      value: pct(avg),
    });
  }
  return out.slice(-7);
}

function buildTeamVelocity(completion: { date: string; completion_pct: number }[]): VelocityPoint[] {
  return completion.slice(-7).map((c) => ({
    label: String(c.date).slice(5),
    value: pct(c.completion_pct),
  }));
}

function buildBottleneckTreemap(
  modules: HatchRepDetailedProgressPayload['modules'] | null,
  heatmap: HatchTeamHeatmapCell[],
  memberId: string | null,
): TreemapNode[] {
  if (memberId && modules?.length) {
    return modules
      .filter((m) => {
        const b = moduleStatusBucket(m.status);
        return b === 'stuck' || b === 'active';
      })
      .map((m) => ({
        name: m.module_title.length > 22 ? `${m.module_title.slice(0, 20)}…` : m.module_title,
        size: Math.max(1, m.time_spent_seconds || m.blocks_total || 1),
        fill: moduleStatusBucket(m.status) === 'stuck' ? '#ef4444' : '#f59e0b',
      }))
      .sort((a, b) => b.size - a.size)
      .slice(0, 6);
  }

  const stuck = heatmap.filter((h) => {
    const s = (h.status ?? '').toLowerCase();
    return s === 'in_progress' || s === 'failed';
  });
  const byMod = new Map<string, { title: string; count: number }>();
  for (const h of stuck) {
    const row = byMod.get(h.module_id) ?? { title: h.module_title, count: 0 };
    row.count += 1;
    byMod.set(h.module_id, row);
  }
  return [...byMod.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 6)
    .map((m, i) => ({
      name: m.title.length > 22 ? `${m.title.slice(0, 20)}…` : m.title,
      size: m.count,
      fill: ['#f97316', '#ef4444', '#eab308', '#3b82f6', '#6366f1', '#64748b'][i % 6]!,
    }));
}

function buildLoginHeatmap(sessions: RepSkillSessionRow[], lastActive?: string | null): number[][] {
  const grid = Array.from({ length: 7 }, () => Array(HOUR_SLOTS.length).fill(0));
  for (const s of sessions) {
    const t = new Date(s.date).getTime();
    if (!Number.isFinite(t)) continue;
    const d = new Date(t);
    const dow = (d.getDay() + 6) % 7;
    const hour = d.getHours();
    const slot = hour < 9 ? 0 : hour < 12 ? 1 : hour < 15 ? 2 : hour < 18 ? 3 : hour < 21 ? 4 : 5;
    grid[dow]![slot]! += 1;
  }
  if (lastActive && sessions.length === 0) {
    const t = new Date(lastActive).getTime();
    if (Number.isFinite(t)) {
      const d = new Date(t);
      const dow = (d.getDay() + 6) % 7;
      const hour = d.getHours();
      const slot = hour < 9 ? 0 : hour < 12 ? 1 : hour < 15 ? 2 : hour < 18 ? 3 : hour < 21 ? 4 : 5;
      grid[dow]![slot]! += 1;
    }
  }
  return grid;
}

function buildProgressStack(
  completion: { date: string; completion_pct: number }[],
  modules: HatchRepDetailedProgressPayload['modules'] | null,
): ProgressStackPoint[] {
  if (modules?.length) {
    const done = modules.filter((m) => moduleStatusBucket(m.status) === 'done').length;
    const active = modules.filter((m) => moduleStatusBucket(m.status) === 'active').length;
    const stuck = modules.filter((m) => moduleStatusBucket(m.status) === 'stuck').length;
    const pending = modules.length - done - active - stuck;
    const steps = 6;
    return Array.from({ length: steps }, (_, i) => {
      const t = (i + 1) / steps;
      return {
        label: `W${i + 1}`,
        done: Math.round(done * t),
        active: Math.round(active * Math.min(1, t + 0.2)),
        stuck: Math.round(stuck * Math.min(1, t * 0.8)),
        pending: Math.max(0, Math.round(pending * (1 - t * 0.5))),
      };
    });
  }
  return completion.slice(-6).map((c) => ({
    label: String(c.date).slice(5),
    done: pct(c.completion_pct),
    active: pct(Math.max(0, 100 - c.completion_pct) * 0.4),
    stuck: pct(Math.max(0, 100 - c.completion_pct) * 0.15),
    pending: pct(Math.max(0, 100 - c.completion_pct) * 0.45),
  }));
}

function findTopAchievement(modules: HatchRepDetailedProgressPayload['modules'] | null) {
  if (!modules?.length) return null;
  const done = modules.filter((m) => moduleStatusBucket(m.status) === 'done');
  if (!done.length) return null;
  const best = done[done.length - 1]!;
  return {
    title: best.module_title,
    pct: 100,
  };
}

function ChartTooltip({
  active,
  payload,
  label,
  formatter,
}: {
  active?: boolean;
  payload?: Array<{ value?: number; name?: string; color?: string }>;
  label?: string;
  formatter?: (value: number, name: string) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-[12px] shadow-xl">
      {label ? <p className="mb-1 text-[color:var(--t3)]">{label}</p> : null}
      {payload.map((p) => (
        <p key={p.name} className="font-medium text-[color:var(--t1)]">
          {formatter ? formatter(p.value ?? 0, p.name ?? '') : `${p.name}: ${p.value}`}
        </p>
      ))}
    </div>
  );
}

function Panel({ title, subtitle, icon: Icon, children, className, compact }: PanelProps) {
  return (
    <article
      className={cn(
        ENTERPRISE_SURFACE_PANEL,
        'flex h-full flex-col',
        compact ? 'px-3 pb-3 pt-3' : 'px-5 pb-5 pt-5',
        className,
      )}
    >
      <div className={cn('flex items-start gap-3', compact ? 'mb-2' : 'mb-4')}>
        {Icon ? (
          <span
            className={cn(
              'rounded-lg bg-[color:var(--s3)] ring-1 ring-[color:var(--line2)]',
              compact ? 'p-1' : 'mt-0.5 p-1.5',
            )}
          >
            <Icon className={cn('text-[color:var(--blue)]', compact ? 'size-3' : 'size-3.5')} />
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          <h3
            className={cn(
              'font-semibold text-[color:var(--t1)]',
              compact ? 'text-[12px]' : 'text-[14px]',
            )}
          >
            {title}
          </h3>
          {subtitle ? (
            <p
              className={cn(
                'text-[color:var(--t2)]',
                compact ? 'mt-0.5 text-[10px]' : 'mt-0.5 text-[12px]',
              )}
            >
              {subtitle}
            </p>
          ) : null}
        </div>
      </div>
      <div className="min-h-0 flex-1">{children}</div>
    </article>
  );
}

function EmptyChart({
  message,
  compact,
  tall,
}: {
  message: string;
  compact?: boolean;
  tall?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex items-center justify-center text-center text-[color:var(--t3)]',
        tall ? 'h-[128px] text-[12px]' : compact ? 'h-[88px] text-[12px]' : 'h-[180px] text-[12px]',
      )}
    >
      {message}
    </div>
  );
}

function BottleneckTreemap({ nodes, compact }: { nodes: TreemapNode[]; compact?: boolean }) {
  const total = nodes.reduce((a, n) => a + n.size, 0) || 1;
  return (
    <div className={cn('flex flex-wrap gap-1.5', compact ? 'h-[110px]' : 'h-[200px]')}>
      {nodes.map((node) => {
        const share = node.size / total;
        const flexBasis = `${Math.max(28, Math.round(share * 100))}%`;
        return (
          <div
            key={node.name}
            className="flex min-h-[56px] min-w-[80px] flex-1 flex-col justify-end rounded-[6px] p-2"
            style={{ backgroundColor: node.fill, flexBasis }}
            title={`${node.name}: ${node.size}`}
          >
            <span className="line-clamp-2 text-[10px] font-medium leading-tight text-white">{node.name}</span>
          </div>
        );
      })}
    </div>
  );
}

// ─── Main dashboard ────────────────────────────────────────────────────────────

type Props = {
  memberId: string | null;
  memberRep: HatchRepProgressRow | null;
  memberDetail: HatchRepDetailedProgressPayload | null;
  memberSessions: RepSkillSessionRow[];
  reps: HatchRepProgressRow[];
  /** Headline enrolled count — matches Workspace / Team KPIs when provided. */
  totalEnrolled?: number;
  heatmap: HatchTeamHeatmapCell[];
  completion: { date: string; completion_pct: number }[];
  rangeDays: number;
  detailLoading?: boolean;
  /** Smaller layout for empty-state previews — first chart row only. */
  compact?: boolean;
  /** Taller chart area when `compact` (empty-state preview). */
  compactTall?: boolean;
  /** When set with `compact`, only render the first N panels from row 1. */
  panelLimit?: number;
  /** Taller charts for the manager Performance tab. */
  large?: boolean;
};

export function MemberAnalyticsDashboard({
  memberId,
  memberRep,
  memberDetail,
  memberSessions,
  reps,
  totalEnrolled,
  heatmap,
  completion,
  rangeDays,
  detailLoading,
  compact = false,
  compactTall = false,
  panelLimit,
  large = false,
}: Props) {
  const isMemberView = Boolean(memberId && memberRep);
  const enrolledCount = Math.max(totalEnrolled ?? reps.length, reps.length);

  const completionPct = isMemberView
    ? pct(memberDetail?.progress_percent ?? memberRep?.progress_percent ?? 0)
    : pct(
        reps.length
          ? reps.reduce((a, r) => a + r.progress_percent, 0) / reps.length
          : completion.at(-1)?.completion_pct ?? 0,
      );

  const velocityData = useMemo(() => {
    if (isMemberView) {
      return buildVelocityFromSessions(memberSessions, completionPct);
    }
    return buildTeamVelocity(completion);
  }, [isMemberView, memberSessions, completionPct, completion]);

  const studyData = useMemo(() => {
    if (isMemberView && memberDetail?.modules) {
      return memberSessions.length
        ? buildStudyTimeFromSessions(memberSessions)
        : buildStudyTimeFromModules(memberDetail.modules);
    }
    const activeReps = reps.filter((r) => {
      if (!r.last_active_at) return false;
      const t = new Date(r.last_active_at).getTime();
      return Number.isFinite(t) && Date.now() - t <= 7 * 86400000;
    });
    return DAY_LABELS.slice(0, 5).map((day, i) => ({
      day,
      minutes: Math.round((activeReps.length / Math.max(1, enrolledCount)) * STUDY_TARGET_MINS * (0.6 + i * 0.1)),
    }));
  }, [isMemberView, memberDetail, memberSessions, reps, enrolledCount]);

  const engagementData = useMemo(() => {
    if (isMemberView && memberDetail?.modules) {
      return buildMemberEngagement(memberDetail.modules);
    }
    return buildTeamEngagement(reps);
  }, [isMemberView, memberDetail, reps]);

  const modulesDoneData = useMemo(() => {
    if (isMemberView && memberDetail?.modules) {
      return memberDetail.modules.slice(0, 6).map((m) => ({
        name: m.module_title.length > 12 ? `${m.module_title.slice(0, 10)}…` : m.module_title,
        value: moduleStatusBucket(m.status) === 'done' ? 100 : pct((m.blocks_completed / Math.max(1, m.blocks_total)) * 100),
      }));
    }
    const byTeam = new Map<string, number[]>();
    for (const r of reps) {
      const tl = teamLabel(r);
      const arr = byTeam.get(tl) ?? [];
      arr.push(r.completed_modules);
      byTeam.set(tl, arr);
    }
    return [...byTeam.entries()]
      .slice(0, 4)
      .map(([name, vals]) => ({
        name: name.length > 10 ? `${name.slice(0, 8)}…` : name,
        value: vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0,
      }));
  }, [isMemberView, memberDetail, reps]);

  const bottleneckData = useMemo(
    () => buildBottleneckTreemap(memberDetail?.modules ?? null, heatmap, memberId),
    [memberDetail, heatmap, memberId],
  );

  const loginGrid = useMemo(
    () => buildLoginHeatmap(memberSessions, memberRep?.last_active_at),
    [memberSessions, memberRep],
  );

  const progressStack = useMemo(
    () => buildProgressStack(completion, memberDetail?.modules ?? null),
    [completion, memberDetail],
  );

  const achievement = useMemo(
    () => findTopAchievement(memberDetail?.modules ?? null),
    [memberDetail],
  );

  const recentActive = useMemo(() => {
    const now = Date.now();
    return reps.filter((r) => {
      if (!r.last_active_at) return false;
      const t = new Date(r.last_active_at).getTime();
      return Number.isFinite(t) && now - t <= 7 * 86400000;
    }).length;
  }, [reps]);

  const avgScore = isMemberView
    ? memberRep?.avg_score != null
      ? Math.round(memberRep.avg_score)
      : memberSessions.length
        ? Math.round(memberSessions.reduce((a, s) => a + s.score, 0) / memberSessions.length)
        : null
    : reps.filter((r) => r.avg_score != null).length
      ? Math.round(
          reps.filter((r) => r.avg_score != null).reduce((a, r) => a + (r.avg_score ?? 0), 0) /
            reps.filter((r) => r.avg_score != null).length,
        )
      : null;

  const maxHeat = Math.max(1, ...loginGrid.flat());
  const compactPreview = compact && compactTall;
  const panelCompact = compact;
  const chartH1 = compactPreview
    ? 'h-[128px]'
    : compact
      ? 'h-[88px]'
      : large
        ? 'h-[300px]'
        : 'h-[180px]';
  const chartH2 = compactPreview
    ? 'h-[144px]'
    : compact
      ? 'h-[110px]'
      : large
        ? 'h-[340px]'
        : 'h-[200px]';

  if (detailLoading) {
    return (
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className={cn(ENTERPRISE_SURFACE_PANEL, 'h-[240px] animate-pulse bg-[color:var(--s2)]')}
          />
        ))}
      </div>
    );
  }

  const previewLimit = compact && panelLimit != null ? Math.max(1, panelLimit) : null;
  const row1GridClass = cn(
    'grid',
    compact
      ? compactPreview
        ? 'grid-cols-2 gap-3 sm:gap-4'
        : previewLimit
          ? 'grid-cols-2 gap-2'
          : 'grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4'
      : 'grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4',
  );

  const row1Panels = [
    <Panel
      key="velocity"
      title={isMemberView ? 'Progress velocity' : 'Team velocity'}
      subtitle={isMemberView ? 'Score trend over time' : 'Completion % trend'}
      icon={TrendingUp}
      compact={panelCompact}
    >
      {velocityData.length === 0 ? (
        <EmptyChart message="No trend data yet" compact={panelCompact} tall={compactPreview} />
      ) : (
        <div className={chartH1}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={velocityData} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="velGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22c55e" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--t3)' }} tickLine={false} axisLine={false} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: 'var(--t3)' }} tickLine={false} axisLine={false} width={28} />
              <Tooltip content={<ChartTooltip formatter={(v) => `${v}%`} />} />
              <Area type="monotone" dataKey="value" stroke="#22c55e" fill="url(#velGrad)" strokeWidth={2} dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </Panel>,
    <Panel
      key="study"
      title="Active study time"
      subtitle={`Target: ${STUDY_TARGET_MINS} mins / day`}
      icon={Clock3}
      compact={panelCompact}
    >
      <div className={chartH1}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={studyData} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
            <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="day" tick={{ fontSize: 10, fill: 'var(--t3)' }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fontSize: 10, fill: 'var(--t3)' }} tickLine={false} axisLine={false} width={28} />
            <ReferenceLine y={STUDY_TARGET_MINS} stroke="var(--t3)" strokeDasharray="4 4" />
            <Tooltip content={<ChartTooltip formatter={(v) => `${v} mins`} />} />
            <Bar dataKey="minutes" fill="#94a3b8" radius={[4, 4, 0, 0]} maxBarSize={32} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Panel>,
    <Panel
      key="completion"
      title={isMemberView ? 'Overall completion' : 'Team completion'}
      subtitle={isMemberView ? repDisplayName(memberRep!) : 'Average across enrolled reps'}
      icon={Target}
      compact={panelCompact}
    >
      <div className={cn('flex w-full items-center justify-center', chartH1)}>
        <CompletionGauge value={completionPct} compact={panelCompact} />
      </div>
    </Panel>,
    <Panel
      key="engagement"
      title={isMemberView ? 'Module status' : 'Engagement by status'}
      subtitle={isMemberView ? 'Current module breakdown' : 'Team member activity bands'}
      icon={Users}
      compact={panelCompact}
    >
      {engagementData.length === 0 ? (
        <EmptyChart message="No engagement data" compact={panelCompact} tall={compactPreview} />
      ) : (
        <div className={cn('flex items-center gap-3', chartH1, panelCompact && 'gap-2')}>
          <div
            className={cn(
              'h-full flex-shrink-0',
              compactPreview ? 'w-[88px]' : panelCompact ? 'w-[72px]' : 'w-[120px]',
            )}
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={engagementData}
                  dataKey="value"
                  innerRadius={compactPreview ? 26 : panelCompact ? 22 : 36}
                  outerRadius={compactPreview ? 38 : panelCompact ? 34 : 56}
                  strokeWidth={0}
                  paddingAngle={2}
                >
                  {engagementData.map((s) => (
                    <Cell key={s.name} fill={s.fill} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className={cn('min-w-0 flex-1', panelCompact ? 'space-y-1' : 'space-y-2')}>
            {engagementData.map((s) => {
              const total = engagementData.reduce((a, x) => a + x.value, 0);
              const share = total ? Math.round((s.value / total) * 100) : 0;
              return (
                <li
                  key={s.name}
                  className={cn(
                    'flex items-center justify-between gap-2',
                    panelCompact ? 'text-[10px]' : 'text-[12px]',
                  )}
                >
                  <span className="flex items-center gap-1.5 text-[color:var(--t2)]">
                    <span className="size-2 rounded-full" style={{ background: s.fill }} />
                    {s.name}
                  </span>
                  <span className="font-semibold tabular-nums text-[color:var(--t1)]">{share}%</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Panel>,
  ];

  const visibleRow1Panels = previewLimit ? row1Panels.slice(0, previewLimit) : row1Panels;

  return (
    <div className={cn(compact ? 'space-y-2' : 'mt-6 space-y-4')}>
      {/* Row 1 — velocity, study time, gauge, engagement */}
      <div className={row1GridClass}>{visibleRow1Panels}</div>

      {!compact ? (
      <div className={cn('grid grid-cols-1 lg:grid-cols-3', 'gap-4')}>
        <Panel
          title={isMemberView ? 'Module progress' : 'Modules completed'}
          subtitle={isMemberView ? 'Progress per assigned module' : 'Average modules done by team'}
          icon={BookOpen}
          compact={compact}
        >
          {modulesDoneData.length === 0 ? (
            <EmptyChart message="No module data" compact={compact} />
          ) : (
            <div className={chartH2}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={modulesDoneData} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 9, fill: 'var(--t3)' }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: 'var(--t3)' }} tickLine={false} axisLine={false} width={28} />
                  <Tooltip content={<ChartTooltip formatter={(v) => `${v}${isMemberView ? '%' : ''}`} />} />
                  <Bar dataKey="value" fill="#e2e8f0" radius={[4, 4, 0, 0]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel
          title={isMemberView ? 'Where they are stuck' : 'Operational bottlenecks'}
          subtitle={isMemberView ? 'Modules needing attention' : 'Modules with most stalled reps'}
          icon={Zap}
          compact={compact}
        >
          {bottleneckData.length === 0 ? (
            <EmptyChart message="No bottlenecks detected" compact={compact} />
          ) : (
            <BottleneckTreemap nodes={bottleneckData} compact={compact} />
          )}
        </Panel>

        <Panel title="Daily login activity" subtitle="Past 7 days · time of day" icon={Activity} compact={compact}>
          <div className={cn('space-y-1.5', compact && 'scale-[0.92] origin-top-left')}>
            <div className="grid grid-cols-[2rem_repeat(6,1fr)] gap-1 text-[10px] text-[color:var(--t3)]">
              <span />
              {HOUR_SLOTS.map((h) => (
                <span key={h} className="text-center">
                  {h}
                </span>
              ))}
            </div>
            {DAY_LABELS.map((day, di) => (
              <div key={day} className="grid grid-cols-[2rem_repeat(6,1fr)] gap-1">
                <span className="text-[10px] text-[color:var(--t3)]">{day}</span>
                {HOUR_SLOTS.map((_, hi) => {
                  const v = loginGrid[di]?.[hi] ?? 0;
                  const opacity = v === 0 ? 0.08 : 0.15 + (v / maxHeat) * 0.75;
                  return (
                    <div
                      key={`${day}-${hi}`}
                      className="aspect-square rounded-[3px] bg-white"
                      style={{ opacity }}
                      title={`${day} ${HOUR_SLOTS[hi]}: ${v} sessions`}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </Panel>
      </div>
      ) : null}

      {!compact ? (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel
          title="Progress trend"
          subtitle={`Last ${rangeDays} days · cumulative`}
          icon={TrendingUp}
        >
          <div className="h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={progressStack} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
                <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--t3)' }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 10, fill: 'var(--t3)' }} tickLine={false} axisLine={false} width={28} />
                <Tooltip content={<ChartTooltip />} />
                <Area type="monotone" dataKey="done" stackId="1" stroke={STATUS_COLORS.done} fill={STATUS_COLORS.done} fillOpacity={0.7} />
                <Area type="monotone" dataKey="active" stackId="1" stroke={STATUS_COLORS.active} fill={STATUS_COLORS.active} fillOpacity={0.6} />
                <Area type="monotone" dataKey="stuck" stackId="1" stroke={STATUS_COLORS.stuck} fill={STATUS_COLORS.stuck} fillOpacity={0.5} />
                <Area type="monotone" dataKey="pending" stackId="1" stroke={STATUS_COLORS.pending} fill={STATUS_COLORS.pending} fillOpacity={0.4} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          title={isMemberView ? 'Member snapshot' : 'Active members'}
          subtitle={isMemberView ? 'Key metrics at a glance' : 'Active in the last 7 days'}
          icon={Users}
        >
          <div className="flex h-[200px] flex-col justify-center">
            {isMemberView ? (
              <>
                <p className="text-[clamp(2rem,4vw,2.75rem)] font-bold tabular-nums tracking-[-0.04em] text-[color:var(--t1)]">
                  {avgScore != null ? `${avgScore}%` : `${completionPct}%`}
                </p>
                <p className="mt-2 text-[13px] text-[color:var(--t2)]">
                  {avgScore != null ? 'Average session score' : 'Overall completion'}
                </p>
                <p className="mt-4 text-[12px] text-[color:var(--t3)]">
                  {memberDetail?.completed_modules ?? memberRep?.completed_modules ?? 0} of{' '}
                  {memberDetail?.total_modules ?? memberRep?.total_modules ?? 0} modules done
                  {memberDetail?.total_time_spent_seconds
                    ? ` · ${Math.round(memberDetail.total_time_spent_seconds / 60)} mins studied`
                    : ''}
                </p>
              </>
            ) : (
              <>
                <p className="text-[clamp(2rem,4vw,2.75rem)] font-bold tabular-nums tracking-[-0.04em] text-[color:var(--t1)]">
                  {recentActive}
                </p>
                <p className="mt-2 text-[13px] text-[color:var(--t2)]">
                  active members of {enrolledCount} enrolled
                </p>
                <p className="mt-4 text-[12px] text-[color:var(--t3)]">
                  {Math.round((recentActive / Math.max(1, enrolledCount)) * 100)}% team engagement this week
                </p>
              </>
            )}
          </div>
        </Panel>

        <Panel
          title={isMemberView ? 'Latest achievement' : 'Top completion'}
          subtitle={isMemberView ? 'Most recent module milestone' : 'Highest progress in program'}
          icon={Trophy}
        >
          <div className="flex h-[200px] flex-col items-center justify-center text-center">
            {achievement || isMemberView ? (
              <>
                <span className="mb-3 flex size-12 items-center justify-center rounded-full bg-amber-500/15 ring-1 ring-amber-500/30">
                  <Award className="size-6 text-amber-400" />
                </span>
                {achievement ? (
                  <>
                    <p className="text-[13px] font-semibold text-emerald-400">Completed</p>
                    <p className="mt-1 max-w-[20ch] text-[15px] font-semibold leading-snug text-[color:var(--t1)]">
                      {achievement.title}
                    </p>
                    <p className="mt-2 text-[28px] font-bold tabular-nums text-[color:var(--t1)]">{achievement.pct}%</p>
                  </>
                ) : (
                  <>
                    <p className="text-[13px] font-semibold text-[color:var(--t2)]">In progress</p>
                    <p className="mt-2 text-[28px] font-bold tabular-nums text-[color:var(--t1)]">{completionPct}%</p>
                    <p className="mt-1 text-[12px] text-[color:var(--t3)]">Keep going — first module completion coming up</p>
                  </>
                )}
              </>
            ) : (
              <>
                <span className="mb-3 flex size-12 items-center justify-center rounded-full bg-emerald-500/15 ring-1 ring-emerald-500/30">
                  <Trophy className="size-6 text-emerald-400" />
                </span>
                <p className="text-[13px] font-semibold text-emerald-400">Team average</p>
                <p className="mt-2 text-[28px] font-bold tabular-nums text-[color:var(--t1)]">{completionPct}%</p>
                <p className="mt-1 text-[12px] text-[color:var(--t3)]">Across all enrolled members</p>
              </>
            )}
          </div>
        </Panel>
      </div>
      ) : null}
    </div>
  );
}
