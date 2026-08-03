'use client';

import { type ComponentType, useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Clock3,
  Target,
  TrendingUp,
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
import { ANALYTICS_SURFACE_PANEL } from '@/components/analytics/analyticsChrome';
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
type ProgressStackPoint = { label: string; done: number; active: number; pending: number };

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
    // Sessions payload has scores, not duration , count ~8 mins per scored practice as a floor
    // only when backend study_time_by_day is unavailable.
    byDay.set(dow, (byDay.get(dow) ?? 0) + 8);
  }
  return DAY_LABELS.map((day, i) => ({
    day,
    minutes: Math.min(120, byDay.get(i) ?? 0),
  }));
}

function buildVelocityFromSessions(sessions: RepSkillSessionRow[]): VelocityPoint[] {
  if (sessions.length === 0) return [];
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

function buildLoginGridFromActivity(
  cells: { dow: number; hour_slot: number; count: number }[],
): number[][] {
  const grid = Array.from({ length: 7 }, () => Array(HOUR_SLOTS.length).fill(0));
  for (const cell of cells) {
    const dow = Math.max(0, Math.min(6, cell.dow));
    const slot = Math.max(0, Math.min(HOUR_SLOTS.length - 1, cell.hour_slot));
    grid[dow]![slot]! += Math.max(0, cell.count);
  }
  return grid;
}

function buildLoginHeatmapFromSessions(sessions: RepSkillSessionRow[]): number[][] {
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
  return grid;
}

function buildProgressStackFromStatus(
  points: { date: string; done: number; active: number; pending: number }[],
): ProgressStackPoint[] {
  return points.slice(-14).map((p) => ({
    label: String(p.date).slice(5),
    done: Math.max(0, p.done),
    active: Math.max(0, p.active),
    pending: Math.max(0, p.pending),
  }));
}

function buildProgressStackFromCompletion(
  completion: { date: string; completion_pct: number }[],
): ProgressStackPoint[] {
  // Honest single-series fallback: plot completion % in the "done" band only.
  return completion.slice(-14).map((c) => ({
    label: String(c.date).slice(5),
    done: pct(c.completion_pct),
    active: 0,
    pending: pct(Math.max(0, 100 - c.completion_pct)),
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
      fill: ['#f97316', '#ef4444', '#eab308', '#3b82f6', '#8b5cf6', '#14b8a6'][i % 6]!,
    }));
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
        ANALYTICS_SURFACE_PANEL,
        'flex h-full flex-col',
        compact ? 'px-3 pb-3 pt-3' : 'px-4 pb-4 pt-4 sm:px-5 sm:pb-5 sm:pt-4',
        className,
      )}
    >
      <div className={cn('flex items-start justify-between gap-3', compact ? 'mb-2' : 'mb-3.5')}>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {Icon ? (
              <Icon
                className={cn('shrink-0 text-[color:var(--t3)]', compact ? 'size-3.5' : 'size-4')}
                aria-hidden
              />
            ) : null}
            <h3
              className={cn(
                'font-semibold text-[color:var(--t1)]',
                compact ? 'text-[12px]' : 'text-[13px]',
              )}
            >
              {title}
            </h3>
          </div>
          {subtitle ? (
            <p
              className={cn(
                'text-[color:var(--t3)]',
                compact ? 'mt-0.5 text-[10px]' : 'mt-1 text-[12px] leading-snug',
                Icon && !compact ? 'pl-6' : null,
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
    <div className={cn('flex h-full min-h-0 flex-col gap-3', compact ? 'h-[110px]' : 'min-h-[220px]')}>
      <div className={cn('flex flex-1 flex-wrap content-start gap-2', compact ? 'min-h-[90px]' : 'min-h-[160px]')}>
        {nodes.map((node) => {
          const share = node.size / total;
          const flexBasis = `${Math.max(30, Math.round(share * 100))}%`;
          return (
            <div
              key={node.name}
              className="group relative flex min-h-[72px] min-w-[110px] flex-1 flex-col justify-between overflow-hidden rounded-xl border border-white/10 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
              style={{
                background: `linear-gradient(160deg, color-mix(in oklab, ${node.fill} 88%, white 12%), ${node.fill})`,
                flexBasis,
              }}
              title={`${node.name}: ${node.size}`}
            >
              <span className="line-clamp-2 text-[12px] font-semibold leading-snug text-white drop-shadow-sm">
                {node.name}
              </span>
              <div className="mt-2 flex items-end justify-between gap-2">
                <span className="text-[18px] font-bold tabular-nums tracking-tight text-white">
                  {node.size}
                </span>
                <span className="text-[10px] font-medium uppercase tracking-wide text-white/75">
                  {Math.round(share * 100)}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
      {!compact ? (
        <p className="text-[11px] text-[color:var(--t3)]">
          Tile size reflects how many reps are stalled or in progress on each module.
        </p>
      ) : null}
    </div>
  );
}

// ─── Main dashboard ────────────────────────────────────────────────────────────

type Props = {
  memberId?: string | null;
  memberRep?: HatchRepProgressRow | null;
  memberDetail?: HatchRepDetailedProgressPayload | null;
  memberSessions?: RepSkillSessionRow[];
  reps: HatchRepProgressRow[];
  /** Headline enrolled count , matches Workspace / Team KPIs when provided. */
  totalEnrolled?: number;
  heatmap: HatchTeamHeatmapCell[];
  completion: { date: string; completion_pct: number }[];
  /** Real Mon, Sun study minutes from backend (team or member). */
  studyTimeByDay?: { day: string; minutes: number }[];
  /** Real login/activity density cells from backend. */
  loginActivity?: { dow: number; hour_slot: number; count: number }[];
  /** Real as-of module status counts from backend. */
  progressStatusOverTime?: { date: string; done: number; active: number; pending: number }[];
  rangeDays: number;
  detailLoading?: boolean;
  /** Smaller layout for empty-state previews , first chart row only. */
  compact?: boolean;
  /** Taller chart area when `compact` (empty-state preview). */
  compactTall?: boolean;
  /** When set with `compact`, only render the first N panels from row 1. */
  panelLimit?: number;
  /**
   * Which chart row to show (admin analytics tabs).
   * Default `all` keeps the previous stacked layout (empty-state preview).
   */
  section?: 'overview' | 'modules' | 'trends' | 'all';
};

export function MemberAnalyticsDashboard({
  memberId = null,
  memberRep = null,
  memberDetail = null,
  memberSessions = [],
  reps,
  totalEnrolled: _totalEnrolled,
  heatmap,
  completion,
  studyTimeByDay,
  loginActivity,
  progressStatusOverTime,
  rangeDays,
  detailLoading,
  compact = false,
  compactTall = false,
  panelLimit,
  section = 'all',
}: Props) {
  const isMemberView = Boolean(memberId && memberRep);

  const completionPct = isMemberView
    ? pct(memberDetail?.progress_percent ?? memberRep?.progress_percent ?? 0)
    : pct(
        reps.length
          ? reps.reduce((a, r) => a + r.progress_percent, 0) / reps.length
          : completion.at(-1)?.completion_pct ?? 0,
      );

  const velocityData = useMemo(() => {
    if (isMemberView) {
      const fromSessions = buildVelocityFromSessions(memberSessions);
      if (fromSessions.length) return fromSessions;
      if (progressStatusOverTime?.length) {
        const totalMods = Math.max(
          1,
          ...progressStatusOverTime.map((p) => p.done + p.active + p.pending),
        );
        return progressStatusOverTime.slice(-7).map((p) => ({
          label: String(p.date).slice(5),
          value: pct((p.done / totalMods) * 100),
        }));
      }
      return [];
    }
    return buildTeamVelocity(completion);
  }, [isMemberView, memberSessions, progressStatusOverTime, completion]);

  const studyData = useMemo(() => {
    if (studyTimeByDay?.length) {
      const byLabel = new Map(studyTimeByDay.map((d) => [d.day, d.minutes]));
      return DAY_LABELS.map((day) => ({ day, minutes: Math.max(0, byLabel.get(day) ?? 0) }));
    }
    if (isMemberView && memberSessions.length) {
      return buildStudyTimeFromSessions(memberSessions);
    }
    return DAY_LABELS.map((day) => ({ day, minutes: 0 }));
  }, [studyTimeByDay, isMemberView, memberSessions]);

  const engagementData = useMemo(() => {
    if (isMemberView && memberDetail?.modules) {
      return buildMemberEngagement(memberDetail.modules);
    }
    return buildTeamEngagement(reps);
  }, [isMemberView, memberDetail, reps]);

  const modulesDoneData = useMemo(() => {
    if (isMemberView && memberDetail?.modules) {
      return memberDetail.modules.slice(0, 6).map((m) => {
        const done = moduleStatusBucket(m.status) === 'done';
        return {
          name: m.module_title,
          shortName:
            m.module_title.length > 28 ? `${m.module_title.slice(0, 26)}…` : m.module_title,
          value: done
            ? 100
            : pct((m.blocks_completed / Math.max(1, m.blocks_total)) * 100),
          meta: done
            ? 'Completed'
            : `${m.blocks_completed}/${m.blocks_total} blocks`,
          done,
        };
      });
    }
    const byTeam = new Map<string, number[]>();
    for (const r of reps) {
      const tl = teamLabel(r);
      const arr = byTeam.get(tl) ?? [];
      arr.push(r.completed_modules);
      byTeam.set(tl, arr);
    }
    const rows = [...byTeam.entries()]
      .slice(0, 6)
      .map(([name, vals]) => ({
        name,
        shortName: name.length > 22 ? `${name.slice(0, 20)}…` : name,
        value: vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0,
        meta: `${vals.length} rep${vals.length === 1 ? '' : 's'}`,
        done: false,
      }))
      .sort((a, b) => b.value - a.value);
    return rows;
  }, [isMemberView, memberDetail, reps]);

  const modulesDoneMax = useMemo(
    () => Math.max(1, ...modulesDoneData.map((d) => d.value)),
    [modulesDoneData],
  );

  const bottleneckData = useMemo(
    () => buildBottleneckTreemap(memberDetail?.modules ?? null, heatmap, memberId),
    [memberDetail, heatmap, memberId],
  );

  const loginGrid = useMemo(() => {
    if (loginActivity?.length) return buildLoginGridFromActivity(loginActivity);
    if (isMemberView && memberSessions.length) return buildLoginHeatmapFromSessions(memberSessions);
    return Array.from({ length: 7 }, () => Array(HOUR_SLOTS.length).fill(0));
  }, [loginActivity, isMemberView, memberSessions]);

  const loginStats = useMemo(() => {
    const total = loginGrid.flat().reduce((a, b) => a + b, 0);
    let peakDay = ', ';
    let peakDayCount = 0;
    let peakSlot = ', ';
    let peakSlotCount = 0;
    DAY_LABELS.forEach((day, di) => {
      const dayTotal = (loginGrid[di] ?? []).reduce((a, b) => a + b, 0);
      if (dayTotal > peakDayCount) {
        peakDayCount = dayTotal;
        peakDay = day;
      }
      (loginGrid[di] ?? []).forEach((v, hi) => {
        if (v > peakSlotCount) {
          peakSlotCount = v;
          peakSlot = `${day} ${HOUR_SLOTS[hi]}`;
        }
      });
    });
    const activeDays = DAY_LABELS.filter((_, di) =>
      (loginGrid[di] ?? []).some((v) => v > 0),
    ).length;
    return { total, peakDay, peakDayCount, peakSlot, peakSlotCount, activeDays };
  }, [loginGrid]);

  const progressStack = useMemo(() => {
    if (progressStatusOverTime?.length) {
      return buildProgressStackFromStatus(progressStatusOverTime);
    }
    return buildProgressStackFromCompletion(completion);
  }, [progressStatusOverTime, completion]);

  const studyConsistency = useMemo(() => {
    const totalMins = studyData.reduce((a, d) => a + d.minutes, 0);
    const daysMet = studyData.filter((d) => d.minutes >= STUDY_TARGET_MINS).length;
    const activeDays = studyData.filter((d) => d.minutes > 0).length;
    const avgDaily = activeDays ? Math.round(totalMins / activeDays) : 0;
    return { totalMins, daysMet, activeDays, avgDaily };
  }, [studyData]);

  const needsAttention = useMemo(() => {
    const now = Date.now();
    const rows = reps
      .map((r) => {
        const name =
          r.full_name?.trim() || r.email?.split('@')[0]?.trim() || 'Member';
        const shortName = name.length > 22 ? `${name.slice(0, 20)}…` : name;
        const last = r.last_active_at ? new Date(r.last_active_at).getTime() : NaN;
        const idleDays = Number.isFinite(last) ? (now - last) / 86400000 : 999;
        if (r.progress_percent >= 100 || r.enrollment_status === 'completed') return null;
        if (r.progress_percent === 0) {
          return { name: shortName, reason: 'Not started', idleDays, progress: 0 };
        }
        if (idleDays > 7) {
          return {
            name: shortName,
            reason: idleDays > 14 ? 'Inactive' : 'Slowing',
            idleDays,
            progress: pct(r.progress_percent),
          };
        }
        return null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => b.idleDays - a.idleDays)
      .slice(0, 5);
    return rows;
  }, [reps]);

  const scoreBands = useMemo(() => {
    const scored = reps.filter((r) => r.avg_score != null && Number.isFinite(r.avg_score));
    const bands = [
      { name: 'Strong · 70+', value: 0, fill: STATUS_COLORS.done },
      { name: 'Developing · 40 to 69', value: 0, fill: STATUS_COLORS.stuck },
      { name: 'Needs work · <40', value: 0, fill: '#ef4444' },
    ];
    for (const r of scored) {
      const s = r.avg_score ?? 0;
      if (s >= 70) bands[0]!.value += 1;
      else if (s >= 40) bands[1]!.value += 1;
      else bands[2]!.value += 1;
    }
    return {
      bands: bands.filter((b) => b.value > 0),
      scoredCount: scored.length,
    };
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
  const chartH1 = compactPreview ? 'h-[128px]' : compact ? 'h-[88px]' : 'h-[180px]';
  const chartH2 = compactPreview ? 'h-[144px]' : compact ? 'h-[110px]' : 'h-[200px]';

  if (detailLoading) {
    return (
      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className={cn(ANALYTICS_SURFACE_PANEL, 'h-[240px] animate-pulse bg-[color:var(--s2)]')}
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
      : 'grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4',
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
            <Bar dataKey="minutes" fill="var(--blue)" radius={[4, 4, 0, 0]} maxBarSize={32} />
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
  const showOverview = section === 'all' || section === 'overview';
  const showModules = !compact && (section === 'all' || section === 'modules');
  const showTrends = !compact && (section === 'all' || section === 'trends');

  return (
    <div className={cn(compact ? 'space-y-2' : 'space-y-4')}>
      {showOverview ? <div className={row1GridClass}>{visibleRow1Panels}</div> : null}

      {showModules ? (
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Panel
          title={isMemberView ? 'Module progress' : 'Modules completed'}
          subtitle={
            isMemberView
              ? 'Progress per assigned module'
              : 'Average modules finished by team'
          }
          icon={BookOpen}
          compact={compact}
          className="min-h-[320px]"
        >
          {modulesDoneData.length === 0 ? (
            <EmptyChart message="No module data" compact={compact} />
          ) : (
            <div className="flex h-full min-h-[240px] flex-col">
              <div className="mb-4 flex items-end justify-between gap-3 rounded-xl border border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] px-3.5 py-3">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
                    {isMemberView ? 'Avg progress' : 'Top average'}
                  </p>
                  <p className="mt-0.5 text-[22px] font-bold tabular-nums tracking-tight text-[color:var(--t1)]">
                    {isMemberView
                      ? `${Math.round(
                          modulesDoneData.reduce((a, r) => a + r.value, 0) /
                            Math.max(1, modulesDoneData.length),
                        )}%`
                      : modulesDoneData[0]?.value ?? 0}
                    {!isMemberView ? (
                      <span className="ml-1 text-[13px] font-semibold text-[color:var(--t2)]">
                        modules
                      </span>
                    ) : null}
                  </p>
                </div>
                <p className="max-w-[14ch] text-right text-[11px] leading-snug text-[color:var(--t2)]">
                  {isMemberView
                    ? `${modulesDoneData.filter((r) => r.done).length} of ${modulesDoneData.length} done`
                    : modulesDoneData[0]?.shortName
                      ? `Led by ${modulesDoneData[0].shortName}`
                      : `${modulesDoneData.length} teams`}
                </p>
              </div>

              <ul className="flex min-h-0 flex-1 flex-col gap-3">
                {modulesDoneData.map((row, index) => {
                  const widthPct = isMemberView
                    ? row.value
                    : Math.round((row.value / modulesDoneMax) * 100);
                  return (
                    <li key={`${row.name}-${index}`} className="min-w-0">
                      <div className="mb-1.5 flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-[color:var(--s2)] text-[10px] font-bold tabular-nums text-[color:var(--t3)] ring-1 ring-[color:var(--line2)]">
                            {index + 1}
                          </span>
                          <span className="truncate text-[12px] font-semibold text-[color:var(--t1)]">
                            {row.shortName}
                          </span>
                        </div>
                        <div className="shrink-0 text-right">
                          <span className="text-[12px] font-bold tabular-nums text-[color:var(--t1)]">
                            {isMemberView ? `${row.value}%` : row.value}
                          </span>
                          <span className="ml-1.5 text-[10px] text-[color:var(--t3)]">{row.meta}</span>
                        </div>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[color:var(--s2)] ring-1 ring-inset ring-[color:var(--line2)]">
                        <div
                          className={cn(
                            'h-full rounded-full transition-[width] duration-500',
                            row.done
                              ? 'bg-emerald-500'
                              : 'bg-[linear-gradient(90deg,color-mix(in_oklab,var(--blue)_70%,transparent),var(--blue))]',
                          )}
                          style={{ width: `${Math.max(row.value > 0 ? 4 : 0, widthPct)}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </Panel>

        <Panel
          title={isMemberView ? 'Where they are stuck' : 'Operational bottlenecks'}
          subtitle={isMemberView ? 'Modules needing attention' : 'Modules with most stalled reps'}
          icon={Zap}
          compact={compact}
          className="min-h-[320px]"
        >
          {bottleneckData.length === 0 ? (
            <EmptyChart message="No bottlenecks detected" compact={compact} />
          ) : (
            <BottleneckTreemap nodes={bottleneckData} compact={compact} />
          )}
        </Panel>

        <Panel
          title="Daily login activity"
          subtitle="When the team shows up · last 7 days"
          icon={Activity}
          compact={compact}
          className="min-h-[320px]"
        >
          <div className="flex h-full min-h-[240px] flex-col gap-4">
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: 'Sessions', value: String(loginStats.total) },
                { label: 'Active days', value: `${loginStats.activeDays}/7` },
                {
                  label: 'Peak day',
                  value: loginStats.peakDayCount > 0 ? loginStats.peakDay : '·',
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-2.5 py-2.5 dark:bg-[color:var(--s3)]"
                >
                  <p className="text-[10px] font-medium uppercase tracking-[0.05em] text-[color:var(--t3)]">
                    {stat.label}
                  </p>
                  <p className="mt-1 text-[15px] font-bold tabular-nums tracking-tight text-[color:var(--t1)]">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="min-w-0 flex-1 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-3 dark:bg-[color:var(--s3)]">
              <div className="mb-2 grid grid-cols-[2rem_repeat(6,1fr)] gap-1 text-[9px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                <span />
                {HOUR_SLOTS.map((h) => (
                  <span key={h} className="text-center">
                    {h}
                  </span>
                ))}
              </div>
              <div className="space-y-1">
                {DAY_LABELS.map((day, di) => (
                  <div key={day} className="grid grid-cols-[2rem_repeat(6,1fr)] gap-1">
                    <span className="flex items-center text-[10px] font-semibold text-[color:var(--t2)]">
                      {day}
                    </span>
                    {HOUR_SLOTS.map((_, hi) => {
                      const v = loginGrid[di]?.[hi] ?? 0;
                      // Light mode: --s2/--s3 are nearly white , mix against --t1 so empty
                      // cells stay visible and heat levels read clearly.
                      const emptyFill =
                        'color-mix(in oklab, var(--t1) 7%, var(--s1))';
                      const intensity = v === 0 ? 0 : 0.28 + (v / maxHeat) * 0.72;
                      const isPeak =
                        v > 0 &&
                        loginStats.peakSlotCount > 0 &&
                        v === loginStats.peakSlotCount;
                      return (
                        <div
                          key={`${day}-${hi}`}
                          className={cn(
                            'aspect-square rounded-[5px] border border-[color:var(--line2)] transition-transform',
                            isPeak &&
                              'ring-2 ring-[color:var(--blue)] ring-offset-1 ring-offset-[color:var(--s1)] dark:ring-offset-[color:var(--s3)]',
                          )}
                          style={{
                            backgroundColor:
                              v === 0
                                ? emptyFill
                                : `color-mix(in oklab, var(--blue) ${Math.round(intensity * 100)}%, ${emptyFill})`,
                          }}
                          title={`${day} ${HOUR_SLOTS[hi]}: ${v} session${v === 1 ? '' : 's'}`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <p className="truncate text-[11px] text-[color:var(--t3)]">
                {loginStats.peakSlotCount > 0
                  ? `Busiest window · ${loginStats.peakSlot}`
                  : 'No login sessions in this window yet'}
              </p>
              <div className="flex shrink-0 items-center gap-1.5">
                <span className="text-[9px] font-medium uppercase tracking-wide text-[color:var(--t3)]">
                  Less
                </span>
                {[0.2, 0.4, 0.6, 0.8, 1].map((level) => (
                  <span
                    key={level}
                    className="size-2.5 rounded-[3px] border border-[color:var(--line2)]"
                    style={{
                      backgroundColor: `color-mix(in oklab, var(--blue) ${Math.round(level * 100)}%, color-mix(in oklab, var(--t1) 7%, var(--s1)))`,
                    }}
                  />
                ))}
                <span className="text-[9px] font-medium uppercase tracking-wide text-[color:var(--t3)]">
                  More
                </span>
              </div>
            </div>
          </div>
        </Panel>
      </div>
      ) : null}

      {showTrends ? (
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Panel
          title="Progress trend"
          subtitle={`Last ${rangeDays} days · modules done / active / pending`}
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
                <Area type="monotone" dataKey="pending" stackId="1" stroke={STATUS_COLORS.pending} fill={STATUS_COLORS.pending} fillOpacity={0.4} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          title="Study consistency"
          subtitle={`Days meeting ${STUDY_TARGET_MINS} min target · last 7 days`}
          icon={Clock3}
        >
          <div className="flex h-[200px] flex-col justify-between">
            <div>
              <p className="text-[clamp(2rem,4vw,2.75rem)] font-bold tabular-nums tracking-[-0.04em] text-[color:var(--t1)]">
                {studyConsistency.daysMet}
                <span className="ml-1 text-[16px] font-semibold text-[color:var(--t3)]">/ 7</span>
              </p>
              <p className="mt-1 text-[13px] text-[color:var(--t2)]">days hit the daily target</p>
            </div>
            <div className="grid grid-cols-2 gap-3 border-t border-[color:var(--line2)] pt-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.05em] text-[color:var(--t3)]">Total study</p>
                <p className="mt-0.5 text-[18px] font-semibold tabular-nums text-[color:var(--t1)]">
                  {studyConsistency.totalMins >= 60
                    ? `${Math.floor(studyConsistency.totalMins / 60)}h ${studyConsistency.totalMins % 60}m`
                    : `${studyConsistency.totalMins}m`}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.05em] text-[color:var(--t3)]">Avg / active day</p>
                <p className="mt-0.5 text-[18px] font-semibold tabular-nums text-[color:var(--t1)]">
                  {studyConsistency.avgDaily}m
                </p>
              </div>
            </div>
            <div className="flex gap-1 pt-1">
              {studyData.map((d) => (
                <div key={d.day} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                  <div
                    className={cn(
                      'h-1.5 w-full rounded-full',
                      d.minutes >= STUDY_TARGET_MINS
                        ? 'bg-emerald-500'
                        : d.minutes > 0
                          ? 'bg-[color:var(--blue)]/50'
                          : 'bg-[color:var(--s3)]',
                    )}
                  />
                  <span className="text-[9px] text-[color:var(--t3)]">{d.day.slice(0, 1)}</span>
                </div>
              ))}
            </div>
          </div>
        </Panel>

        <Panel
          title="Needs attention"
          subtitle="Slowing, inactive, or not started"
          icon={AlertTriangle}
        >
          <div className="flex h-[200px] flex-col">
            {needsAttention.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center text-center">
                <p className="text-[13px] font-semibold text-emerald-400">All clear</p>
                <p className="mt-1 max-w-[24ch] text-[12px] text-[color:var(--t3)]">
                  No reps are stalled or inactive right now
                </p>
              </div>
            ) : (
              <>
                <p className="mb-2 text-[12px] text-[color:var(--t3)]">
                  <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                    {needsAttention.length}
                  </span>{' '}
                  needing a nudge
                </p>
                <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto">
                  {needsAttention.map((row) => (
                    <li
                      key={row.name}
                      className="flex items-center justify-between gap-2 rounded-md border border-[color:var(--line2)] bg-[color:var(--s3)]/40 px-2.5 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[12px] font-semibold text-[color:var(--t1)]">{row.name}</p>
                        <p className="text-[10px] text-[color:var(--t3)]">
                          {row.reason}
                          {row.idleDays < 900 ? ` · ${Math.round(row.idleDays)}d idle` : ''}
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] font-semibold tabular-nums text-[color:var(--t2)]">
                        {row.progress}%
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </Panel>

        <Panel
          title="Practice score mix"
          subtitle={
            scoreBands.scoredCount
              ? `Avg ${avgScore ?? '·'} · ${scoreBands.scoredCount} scored reps`
              : 'Scores from practice sessions'
          }
          icon={Target}
          className="lg:col-span-3"
        >
          {scoreBands.bands.length === 0 ? (
            <EmptyChart message="No practice scores yet" />
          ) : (
            <div className="grid h-[160px] grid-cols-1 gap-4 sm:grid-cols-[200px_1fr] sm:items-center">
              <div className="h-[140px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={scoreBands.bands}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={42}
                      outerRadius={62}
                      paddingAngle={2}
                    >
                      {scoreBands.bands.map((b) => (
                        <Cell key={b.name} fill={b.fill} />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {scoreBands.bands.map((b) => {
                  const total = scoreBands.bands.reduce((a, x) => a + x.value, 0);
                  const pctShare = total ? Math.round((b.value / total) * 100) : 0;
                  return (
                    <li
                      key={b.name}
                      className="rounded-md border border-[color:var(--line2)] px-3 py-2.5"
                    >
                      <div className="flex items-center gap-2">
                        <span className="size-2.5 rounded-full" style={{ background: b.fill }} />
                        <span className="text-[11px] text-[color:var(--t3)]">{b.name}</span>
                      </div>
                      <p className="mt-1 text-[20px] font-semibold tabular-nums text-[color:var(--t1)]">
                        {b.value}
                        <span className="ml-1.5 text-[12px] font-medium text-[color:var(--t3)]">
                          {pctShare}%
                        </span>
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </Panel>
      </div>
      ) : null}
    </div>
  );
}
