'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  Route,
  Target,
  TrendingUp,
  Trophy,
  Zap,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  Tooltip,
  ResponsiveContainer,
  XAxis,
  YAxis,
  ReferenceLine,
} from 'recharts';
import { SkillRadar, type SkillRadarData } from '@/components/analytics/SkillRadar';
import { authFetch } from '@/lib/api/authFetch';
import { normalizeSessionsPayload } from '@/features/training/fetchTrainingSessionsList';
import { useAuthStore } from '@/store/authStore';
import { getTrainingDashboard } from '@/features/training/api';
import { trainingDashboardQueryKey } from '@/features/training/dashboardQuery';
import { getProgress, type ModuleSummary, type ProgressOverview } from '@/features/hatch-learning/api';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { cn } from '@/lib/utils';
import { ENTERPRISE_SURFACE_PANEL } from '@/components/layout/enterprisePageChrome';
import { DashboardAppFooter } from '@/components/dashboard/DashboardAppFooter';
import { Button } from '@/components/ui/button';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

// ─── Constants ────────────────────────────────────────────────────────────────

const TIMEFRAMES = [
  { id: '7d' as const, label: 'Last 7 days' },
  { id: '30d' as const, label: 'Last 30 days' },
  { id: '90d' as const, label: 'Last 90 days' },
];
type TimeframeId = (typeof TIMEFRAMES)[number]['id'];
const DAY_MS = 86_400_000;
const SURFACE = ENTERPRISE_SURFACE_PANEL;

// ─── Types ────────────────────────────────────────────────────────────────────

type PersonaCompatibilityItem = { name: string; score: number; label: string; disc?: string };
type FrictionObjectionItem = { text: string; severity: 'hot' | 'warm' | 'cold'; frequency: number };
type GoldenPatternItem = { title: string; body: string; badge: string };

type PracticeVolPoint = { label: string; count: number; startMs: number };
type ScoreTrendPoint = { idx: number; label: string; raw: number; roll: number; tipDate: string };
type WeeklyNarrative = {
  headline: string;
  summary: string;
  one_thing_to_do: string;
  encouragement: string;
};
type WeeklyIntelligence = {
  total_sessions: number;
  score_delta: number;
  overall_score_this_week: number;
  narrative: WeeklyNarrative | null;
  narrative_pending: boolean;
};

// ─── Data helpers ─────────────────────────────────────────────────────────────

function sessionScore(row: Record<string, unknown>): number | null {
  const v = row.overall_score ?? row.score;
  return typeof v === 'number' ? Math.round(v) : null;
}

function sessionTimeMs(row: Record<string, unknown>): number | null {
  const s = String(row.completed_at ?? row.started_at ?? '');
  if (!s) return null;
  const t = new Date(s).getTime();
  return Number.isNaN(t) ? null : t;
}

function startOfLocalDay(ts: number) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function timeframeToMs(tf: TimeframeId): number {
  if (tf === '7d') return 7 * DAY_MS;
  if (tf === '30d') return 30 * DAY_MS;
  return 90 * DAY_MS;
}

function sessionsInTimeframe(sessions: Record<string, unknown>[], tf: TimeframeId) {
  const cutoff = Date.now() - timeframeToMs(tf);
  return sessions.filter((r) => {
    const t = sessionTimeMs(r);
    return t != null && t >= cutoff;
  });
}

/** Monday 00:00 local for the calendar week containing `ts`. */
function startOfWeekMs(ts: number) {
  const d = new Date(ts);
  const day = (d.getDay() + 6) % 7;
  d.setHours(0, 0, 0, 0);
  return d.getTime() - day * DAY_MS;
}

/**
 * Practice volume: daily buckets for 7d/30d, weekly for 90d.
 */
function buildPracticeVolume(sessions: Record<string, unknown>[], tf: TimeframeId): PracticeVolPoint[] {
  const inRange = sessionsInTimeframe(sessions, tf);
  const now = Date.now();
  const rangeStart = now - timeframeToMs(tf);
  const useWeek = tf === '90d';

  if (useWeek) {
    let w = startOfWeekMs(rangeStart);
    const out: PracticeVolPoint[] = [];
    let guard = 0;
    while (w < now + 1 && guard++ < 24) {
      const end = w + 7 * DAY_MS;
      const count = inRange.filter((r) => {
        const t = sessionTimeMs(r);
        return t != null && t >= w && t < end;
      }).length;
      const d = new Date(w);
      const label = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      out.push({ label, count, startMs: w });
      w = end;
    }
    return out;
  }

  const nDays = tf === '7d' ? 7 : 30;
  const day0 = startOfLocalDay(now - (nDays - 1) * DAY_MS);
  return Array.from({ length: nDays }, (_, i) => {
    const bs = day0 + i * DAY_MS;
    const end = bs + DAY_MS;
    const count = inRange.filter((r) => {
      const t = sessionTimeMs(r);
      return t != null && t >= bs && t < end;
    }).length;
    const d = new Date(bs);
    return {
      label: `${d.getMonth() + 1}/${d.getDate()}`,
      count,
      startMs: bs,
    };
  });
}

/** Chronological scored sessions + 5-session rolling average. */
function buildScoreTrendSeries(sessions: Record<string, unknown>[], tf: TimeframeId): ScoreTrendPoint[] {
  const inRange = sessionsInTimeframe(sessions, tf);
  const scored = inRange
    .map((r) => ({ t: sessionTimeMs(r), score: sessionScore(r) }))
    .filter((r): r is { t: number; score: number } => r.t != null && r.score != null)
    .sort((a, b) => a.t - b.t);
  const window = 5;
  return scored.map((row, i) => {
    const from = Math.max(0, i - window + 1);
    const slice = scored.slice(from, i + 1).map((s) => s.score);
    const roll = Math.round(slice.reduce((a, b) => a + b, 0) / slice.length);
    const d = new Date(row.t);
    return {
      idx: i + 1,
      label: `#${i + 1}`,
      raw: row.score,
      roll,
      tipDate: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    };
  });
}



function buildWeekOverWeek(sessions: Record<string, unknown>[]) {
  const now = Date.now();
  const LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const mondayOffset = ((new Date().getDay() + 6) % 7) * DAY_MS;
  const weekStart = (offset: number) =>
    startOfLocalDay(now - mondayOffset - offset * 7 * DAY_MS);
  const buildWeek = (offset: number) =>
    LABELS.map((label, i) => {
      const dayStart = weekStart(offset) + i * DAY_MS;
      const dayEnd = dayStart + DAY_MS;
      const inDay = sessions.filter((r) => {
        const t = sessionTimeMs(r); const s = sessionScore(r);
        return t != null && s != null && t >= dayStart && t < dayEnd;
      });
      const avg = inDay.length
        ? Math.round(inDay.reduce((sum, r) => sum + (sessionScore(r) ?? 0), 0) / inDay.length)
        : 0;
      return { label, avg };
    });
  const thisWeek = buildWeek(0);
  const lastWeek = buildWeek(1);
  const scored = (w: { avg: number }[]) => w.filter((d) => d.avg > 0);
  const wavg = (w: { avg: number }[]) => {
    const s = scored(w);
    return s.length ? Math.round(s.reduce((a, d) => a + d.avg, 0) / s.length) : 0;
  };
  const thisAvg = wavg(thisWeek);
  const lastAvg = wavg(lastWeek);
  return { thisWeek, lastWeek, thisAvg, lastAvg, delta: thisAvg - lastAvg };
}



function computeTotalMinutes(sessions: Record<string, unknown>[]): number {
  return sessions.reduce((sum, r) => {
    const dur = typeof r.duration_seconds === 'number' ? Math.round(r.duration_seconds / 60) : 11;
    return sum + dur;
  }, 0);
}

// ─── Practice volume, score trend, course pathway ─────────────────────────────

function PracticeVolTooltip({ active, payload }: { active?: boolean; payload?: { payload?: PracticeVolPoint }[] }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  return (
    <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 shadow-lg">
      <p className="mb-1 text-[11px] font-semibold text-[color:var(--t2)]">{new Date(row.startMs).toLocaleDateString()}</p>
      <p className="text-[13px] font-bold text-[color:var(--t1)]">{row.count} session{row.count !== 1 ? 's' : ''}</p>
    </div>
  );
}

function PracticeVolumeChart({ data, timeframeLabel }: { data: PracticeVolPoint[]; timeframeLabel: string }) {
  const sum = data.reduce((a, d) => a + d.count, 0);
  if (!data.length || sum === 0) {
    return <p className="py-10 text-center text-[12px] text-[color:var(--t2)]">No simulations in this window — book {timeframeLabel.toLowerCase()} practice blocks to track cadence.</p>;
  }
  const maxCount = Math.max(...data.map((d) => d.count), 1);
  const tickInterval = data.length > 18 ? Math.ceil(data.length / 9) : data.length > 11 ? 1 : 0;
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barCategoryGap="18%">
        <CartesianGrid strokeDasharray="3 4" stroke="var(--line2)" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 10, fill: 'var(--t2)' }}
          axisLine={false}
          tickLine={false}
          interval={tickInterval}
          angle={data.length > 14 ? -32 : 0}
          textAnchor={data.length > 14 ? 'end' : 'middle'}
          height={data.length > 14 ? 46 : 24}
        />
        <YAxis
          allowDecimals={false}
          tick={{ fontSize: 10, fill: 'var(--t2)' }}
          axisLine={false}
          tickLine={false}
          domain={[0, Math.ceil(maxCount * 1.2)]}
        />
        <Tooltip content={<PracticeVolTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
        <Bar dataKey="count" name="Sessions" fill="var(--blue)" fillOpacity={0.35} radius={[6, 6, 0, 0]} maxBarSize={48} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function ScoreTrendTooltip({ active, payload }: { active?: boolean; payload?: { payload?: ScoreTrendPoint }[] }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  return (
    <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 shadow-lg">
      <p className="mb-1 text-[11px] text-[color:var(--t2)]">{row.tipDate}</p>
      <p className="text-[12px] text-[color:var(--t2)]">Single call: <span className="font-bold text-[color:var(--t1)]">{row.raw}</span></p>
      <p className="text-[12px] text-[color:var(--t2)]">{row.idx >= 5 ? '5-call avg' : `Avg (${row.idx} call${row.idx !== 1 ? 's' : ''})`}: <span className="font-bold text-[color:var(--blue)]">{row.roll}</span></p>
    </div>
  );
}

function ScoreTrendChart({ series }: { series: ScoreTrendPoint[] }) {
  if (series.length < 2) {
    return <p className="py-10 text-center text-[12px] text-[color:var(--t2)]">Finish two scored simulations in this period to plot score vs. streak.</p>;
  }
  const tickEvery = Math.max(0, Math.floor(series.length / 12));
  const firstRoll = series[0]?.roll ?? 0;
  const lastRoll = series[series.length - 1]?.roll ?? 0;
  const rollDelta = lastRoll - firstRoll;
  return (
    <div className="w-full">
      <ResponsiveContainer width="100%" height={220}>
        <ComposedChart data={series} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 4" stroke="var(--line2)" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--t2)' }} axisLine={false} tickLine={false} interval={tickEvery} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: 'var(--t2)' }} axisLine={false} tickLine={false} ticks={[0, 50, 75, 100]} />
          <Tooltip content={<ScoreTrendTooltip />} />
          <ReferenceLine y={75} stroke="rgba(255,255,255,0.12)" strokeWidth={1} />
          <Bar dataKey="raw" name="Score" fill="color-mix(in oklab, var(--t2) 45%, transparent)" radius={[4, 4, 0, 0]} barSize={series.length > 20 ? 6 : 12} />
          <Line type="monotone" dataKey="roll" name="Rolling avg" stroke="var(--blue)" strokeWidth={2.5} dot={false} activeDot={{ r: 5, fill: 'var(--blue)', strokeWidth: 2, stroke: 'var(--s1)' }} />
        </ComposedChart>
      </ResponsiveContainer>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-2.5 text-[12px] text-[color:var(--t2)]">
        <span>
          <span className="text-[color:var(--t2)]">Bars</span> = each call · <span className="text-[color:var(--blue)] font-semibold">Line</span> = rolling average (last 5)
        </span>
        {series.length >= 5 && (
          <span className="tabular-nums">
            Trend: <span className={cn('font-semibold', rollDelta > 0 ? 'text-[color:var(--blue)]' : rollDelta < 0 ? 'text-red-400' : 'text-[color:var(--t2)]')}>
              {rollDelta > 0 ? `+${rollDelta}` : rollDelta} pts on smoothed curve
            </span>
          </span>
        )}
      </div>
    </div>
  );
}

function WeekOverWeekStrip({ wow }: { wow: ReturnType<typeof buildWeekOverWeek> }) {
  const { thisAvg, lastAvg, delta } = wow;
  if (!thisAvg && !lastAvg) {
    return (
      <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">
        Scatter practice across multiple weekdays this week and last week to unlock a calendar-week comparison (separate from the rolling average above).
      </p>
    );
  }
  return (
    <div className="flex flex-wrap items-stretch gap-2 sm:gap-3">
      {[
        { label: 'This week (avg)', val: thisAvg || '—', box: 'border-[color:var(--bb)] bg-[color:var(--blue)]/6' },
        { label: 'Last week', val: lastAvg || '—', box: 'border-[color:var(--line2)] bg-[color:var(--s2)]' },
        {
          label: 'Week-over-week',
          val: delta === 0 ? 'Flat' : delta > 0 ? `+${delta} pts` : `${delta} pts`,
          box: delta > 0 ? 'border-[color:var(--bb)] bg-[color:var(--blue)]/8' : delta < 0 ? 'border-red-500/25 bg-red-500/5' : 'border-[color:var(--line2)] bg-[color:var(--s2)]',
        },
      ].map((cell) => (
        <div key={cell.label} className={cn('min-w-[100px] flex-1 rounded-xl border px-3 py-2.5 text-center sm:min-w-[120px]', cell.box)}>
          <p className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--t2)]">{cell.label}</p>
          <p className="mt-0.5 text-[18px] font-bold tabular-nums text-[color:var(--t1)]">{typeof cell.val === 'number' && cell.val === 0 ? '—' : cell.val}</p>
        </div>
      ))}
    </div>
  );
}

function CoursePathway({ modules }: { modules: ModuleSummary[] }) {
  const sorted = [...modules].sort((a, b) => a.order_index - b.order_index);
  if (!sorted.length) {
    return <EmptyInsight message="Enroll in a Hatch course to see module progress here." />;
  }
  return (
    <div className="max-h-[min(480px,70vh)] space-y-3 overflow-y-auto pr-1">
      {sorted.map((m) => {
        const total = Math.max(m.blocks_total, 1);
        const done = m.progress_status === 'completed';
        const pct = done ? 100 : Math.min(100, Math.round((100 * m.blocks_completed) / total));
        const scoreBit =
          m.module_score != null ? `Module ${Math.round(m.module_score)}`
            : m.voice_score != null ? `Voice ${Math.round(m.voice_score)}`
              : m.assessment_quiz_score != null ? `Quiz ${Math.round(m.assessment_quiz_score)}`
                : null;
        return (
          <div key={m.id} className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5 sm:px-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 flex-1 text-[12px] font-semibold leading-snug text-[color:var(--t1)]">{m.title}</p>
              <span className={cn(
                'shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide',
                done ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400' : 'border-[color:var(--bb)] bg-[color:var(--blue)]/8 text-[color:var(--blue)]',
              )}>
                {done ? 'Done' : m.progress_status.replace(/_/g, ' ')}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-[color:var(--s3)]">
                <div
                  className={cn('absolute left-0 top-0 h-full rounded-full transition-all', done ? 'bg-emerald-500/80' : 'bg-[color:var(--blue)]/75')}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="w-14 shrink-0 text-right text-[11px] font-semibold tabular-nums text-[color:var(--t2)]">
                {m.blocks_completed}/{m.blocks_total} blocks
              </span>
            </div>
            {scoreBit && (
              <p className="mt-1.5 text-[11px] text-[color:var(--t2)]">Best signal: {scoreBit}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Persona Compatibility ────────────────────────────────────────────────────

function PersonaMatrix({ personas }: { personas: PersonaCompatibilityItem[] }) {
  const pillClass = (score: number) =>
    score >= 75 ? 'text-emerald-400 border-emerald-400/25 bg-emerald-400/8'
      : score >= 65 ? 'text-[color:var(--blue)] border-[color:var(--bb)] bg-[color:var(--blue)]/8'
      : score >= 55 ? 'text-amber-400 border-amber-400/25 bg-amber-400/8'
      : 'text-red-400 border-red-400/25 bg-red-400/8';
  const barColor = (score: number) =>
    score >= 75 ? '#4ade80' : score >= 65 ? 'var(--blue)' : score >= 55 ? '#fbbf24' : '#f87171';
  return (
    <div className="space-y-3">
      {personas.map((p) => (
        <div key={p.disc ?? p.name} className="flex items-center gap-3">
          <span className="min-w-0 shrink-0 text-[12px] leading-snug text-[color:var(--t2)] sm:w-[172px]">{p.name}</span>
          <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-[color:var(--s3)]">
            <div className="absolute left-0 top-0 h-full rounded-full transition-all" style={{ width: `${p.score}%`, background: barColor(p.score), opacity: 0.85 }} />
          </div>
          <span className="w-8 shrink-0 text-right text-[12px] font-bold text-[color:var(--t1)]">{p.score}</span>
          <span className={cn('shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold', pillClass(p.score))}>
            {p.label}
          </span>
        </div>
      ))}
    </div>
  );
}

// ─── Friction Cloud ───────────────────────────────────────────────────────────

function FrictionCloud({ objections }: { objections: FrictionObjectionItem[] }) {
  const pillClass = {
    hot: 'border-red-400/50 bg-red-400/10 text-red-400 shadow-[0_0_8px_rgba(248,113,113,0.2)]',
    warm: 'border-amber-400/35 bg-amber-400/8 text-amber-400',
    cold: 'border-[color:var(--line2)] bg-transparent text-[color:var(--t2)]',
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {objections.map((o) => (
          <span key={o.text} className={cn('rounded-full border px-3.5 py-1.5 text-[12px] font-medium', pillClass[o.severity])}>
            {o.text}
          </span>
        ))}
      </div>
      <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-2.5 text-[12px] leading-relaxed text-[color:var(--t2)]">
        Unresolved objections ranked by frequency and impact from your scored calls.
      </div>
    </div>
  );
}

// ─── Golden Patterns ─────────────────────────────────────────────────────────

function GoldenPatterns({ patterns }: { patterns: GoldenPatternItem[] }) {
  return (
    <div className="space-y-3">
      {patterns.map((p) => (
        <div key={p.title} className="rounded-xl border border-amber-400/20 bg-amber-400/5 px-4 py-3.5">
          <p className="text-[13px] font-semibold text-amber-300">✦ {p.title}</p>
          <p className="mt-1.5 text-[12px] leading-relaxed text-[color:var(--t2)]">{p.body}</p>
          <span className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-400/70">
            ⭐ {p.badge}
          </span>
        </div>
      ))}
    </div>
  );
}

// ─── Empty state ──────────────────────────────────────────────────────────────

function EmptyInsight({ message }: { message: string }) {
  return <p className="py-8 text-center text-[12px] text-[color:var(--t2)]">{message}</p>;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function HatchLearnAnalyticsPage() {
  const { user, initialized } = useAuthStore();
  const [timeframe, setTimeframe] = useState<TimeframeId>('30d');

  const { data: dash, isPending: dashPending } = useQuery({
    queryKey: trainingDashboardQueryKey(user?.id),
    queryFn: ({ signal }) => getTrainingDashboard(signal),
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const { data: progressOverview, isPending: progressPending } = useQuery({
    queryKey: ['hatch-learn-progress', user?.id],
    queryFn: async (): Promise<ProgressOverview | null> => {
      const res = await getProgress();
      if (res.status === 404 || (res.error && res.error.includes('No active enrollment'))) return null;
      if (res.error || res.data == null) return null;
      return res.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const { data: allSessions = [] } = useQuery({
    queryKey: ['analytics-training-sessions', user?.id],
    queryFn: async ({ signal }) => {
      const res = await authFetch<unknown>('/api/training/sessions?limit=200', { signal });
      if (res.error || res.data == null) return [];
      return normalizeSessionsPayload(res.data);
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const { data: skillRadarData, isPending: skillRadarPending } = useQuery({
    queryKey: ['skill-radar', user?.id],
    queryFn: async () => {
      const r = await authFetch<SkillRadarData>('/api/analytics/skill-radar');
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const { data: personaData } = useQuery({
    queryKey: ['persona-compat', user?.id],
    queryFn: async () => {
      const r = await authFetch<{ personas: PersonaCompatibilityItem[] }>('/api/analytics/persona-compatibility');
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const { data: frictionData } = useQuery({
    queryKey: ['friction-objections', user?.id],
    queryFn: async () => {
      const r = await authFetch<{ objections: FrictionObjectionItem[] }>('/api/analytics/friction-objections');
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const { data: goldenData } = useQuery({
    queryKey: ['golden-patterns', user?.id],
    queryFn: async () => {
      const r = await authFetch<{ patterns: GoldenPatternItem[] }>('/api/analytics/golden-patterns');
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const { data: trainingTimeData } = useQuery({
    queryKey: ['training-time', user?.id],
    queryFn: async () => {
      const r = await authFetch<{ total_minutes: number }>('/api/analytics/total-training-time');
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const { data: weeklyIntel } = useQuery({
    queryKey: ['weekly-intelligence', user?.id],
    queryFn: async () => {
      const r = await authFetch<WeeklyIntelligence>('/api/analytics/weekly-intelligence');
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const g = dash?.gamification;

  const periodSessions = useMemo(() => sessionsInTimeframe(allSessions, timeframe), [allSessions, timeframe]);
  const practiceVolume = useMemo(() => buildPracticeVolume(allSessions, timeframe), [allSessions, timeframe]);
  const scoreTrend = useMemo(() => buildScoreTrendSeries(allSessions, timeframe), [allSessions, timeframe]);
  const weekOverWeek = useMemo(() => buildWeekOverWeek(allSessions), [allSessions]);

  const periodAvgScore = useMemo(() => {
    const scored = periodSessions.map(sessionScore).filter((s): s is number => s !== null);
    if (!scored.length) return null;
    return Math.round(scored.reduce((a, b) => a + b, 0) / scored.length);
  }, [periodSessions]);
  const periodScoredCount = useMemo(
    () => periodSessions.reduce((n, r) => n + (sessionScore(r) != null ? 1 : 0), 0),
    [periodSessions],
  );
  const periodMinutes = useMemo(() => computeTotalMinutes(periodSessions), [periodSessions]);

  const totalMinutes = trainingTimeData?.total_minutes ?? computeTotalMinutes(allSessions);
  const totalHours = totalMinutes > 0
    ? totalMinutes >= 60 ? `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m` : `${totalMinutes}m`
    : '—';

  const timeframeLabel = TIMEFRAMES.find((t) => t.id === timeframe)?.label ?? 'This period';

  const skillInsights = useMemo(() => {
    const current = skillRadarData?.current;
    if (!current) return null;
    const rows = Object.entries(current)
      .filter(([k, v]) => typeof v === 'number' && !['calls_analyzed', 'computed_at'].includes(k))
      .map(([key, value]) => ({ key, score: Number(value) }))
      .sort((a, b) => b.score - a.score);
    const strengths = rows.slice(0, 3);
    const growth = [...rows].reverse().slice(0, 3).reverse();
    const topTip = skillRadarData?.tips?.[0]?.tip ?? null;
    const fmt = (k: string) => k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    return {
      strengths: strengths.map((r) => ({ ...r, label: fmt(r.key) })),
      growth: growth.map((r) => ({ ...r, label: fmt(r.key) })),
      topTip,
      weakest: growth[0] ? fmt(growth[0].key) : null,
      weakestScore: growth[0]?.score ?? null,
    };
  }, [skillRadarData]);

  const waiting = Boolean(user?.id && initialized) && (dashPending || progressPending);

  if (waiting) {
    return (
      <ProtectedRoute>
        <AppShell>
          <HatchLearnDashboardShell innerClassName="py-6">
            <RouteMorphLoading label="Loading analytics" variant="embedded" />
          </HatchLearnDashboardShell>
        </AppShell>
      </ProtectedRoute>
    );
  }

  const KPI_TILE = cn(
    'isolate flex min-h-[132px] flex-col overflow-hidden rounded-[12px]',
    'border border-[color:var(--line2)] bg-[color:var(--s3)]',
    'shadow-[0_2px_12px_rgba(0,0,0,0.22)]',
    'transition-[transform,border-color,box-shadow] duration-200',
    'motion-safe:hover:-translate-y-px hover:border-[color:rgba(255,255,255,0.12)] hover:shadow-[0_4px_18px_rgba(0,0,0,0.28)]',
  );

  return (
    <ProtectedRoute>
      <AppShell>
        <HatchLearnDashboardShell innerClassName="!px-10 pb-16">
          <div className="sn-dashboard-readable w-full space-y-8">

            {/* ── Header ──────────────────────────────────────────────────── */}
            <header className="flex flex-col gap-5 border-b border-[color:var(--line2)] pb-7 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">Training Hub</p>
                <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                  Performance Report
                </h1>
                <p className="max-w-xl text-[13px] leading-snug text-[color:var(--t2)]">
                  Skill profile, practice cadence, and coaching signals. Charts follow the timeframe above; course progress is current.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link href="/hatch/learn" className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-[12px] font-semibold text-[color:var(--t1)]',
                    'transition-colors hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)]',
                  )}>
                    <GraduationCap className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                    Course
                    <ChevronRight className="size-3.5 text-[color:var(--t2)]" aria-hidden />
                  </Link>
                  <Link href="/hatch/learn/leaderboard" className="inline-flex h-8 items-center rounded-lg px-3 text-[12px] font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--blue)]">
                    Leaderboard
                  </Link>
                  <Link href="/hatch/learn/history" className="inline-flex h-8 items-center rounded-lg px-3 text-[12px] font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--blue)]">
                    History
                  </Link>
                </div>
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline"
                    className="h-9 w-full min-w-[168px] justify-between rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-[13px] font-medium text-[color:var(--t1)] shadow-none hover:bg-[color:color-mix(in_oklab,var(--s3)_50%,var(--s2)_50%)] sm:w-[180px]"
                    aria-label="Timeframe">
                    <span className="truncate">{TIMEFRAMES.find((t) => t.id === timeframe)?.label}</span>
                    <ChevronDown className="size-4 shrink-0 opacity-60" aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-[180px]">
                  <DropdownMenuRadioGroup value={timeframe} onValueChange={(v) => setTimeframe(v as TimeframeId)}>
                    {TIMEFRAMES.map((t) => (
                      <DropdownMenuRadioItem key={t.id} value={t.id}
                        className="data-[state=checked]:bg-[color:var(--blue)]/14 data-[state=checked]:text-[color:var(--blue)]">
                        {t.label}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </header>

            {/* ── AI Coach Summary ─────────────────────────────────────────── */}
            <section className={cn(SURFACE, 'border-[color:var(--bb)] bg-[color:var(--blue)]/6 px-5 py-5 sm:px-6')}>
              <div className="flex items-start gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--blue)]/12 text-[color:var(--blue)]">
                  <Zap className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">AI Coach Summary</p>
                  {weeklyIntel?.narrative ? (
                    <>
                      <p className="mt-1 text-[14px] font-semibold leading-snug text-[color:var(--t1)]">
                        {weeklyIntel.narrative.headline}
                      </p>
                      <p className="mt-1.5 max-w-3xl text-[13px] leading-relaxed text-[color:var(--t2)]">
                        {weeklyIntel.narrative.summary}
                        {weeklyIntel.narrative.one_thing_to_do && (
                          <> <strong className="text-[color:var(--t1)]">Next step:</strong> {weeklyIntel.narrative.one_thing_to_do}</>
                        )}
                        {weeklyIntel.narrative.encouragement && <> {weeklyIntel.narrative.encouragement}</>}
                      </p>
                    </>
                  ) : weeklyIntel?.narrative_pending ? (
                    <>
                      <p className="mt-1 text-[14px] font-semibold text-[color:var(--t1)]">Generating your AI coaching summary...</p>
                      <p className="mt-1 text-[13px] text-[color:var(--t2)]">We are analyzing your latest performance data. Refresh in a moment.</p>
                    </>
                  ) : (
                    <>
                      <p className="mt-1 text-[14px] font-semibold text-[color:var(--t1)]">Complete scored sessions to unlock your AI coaching summary</p>
                      <p className="mt-1 text-[13px] text-[color:var(--t2)]">Run a few practice sessions and we'll tell you exactly what to work on and why.</p>
                    </>
                  )}
                </div>
                {(weeklyIntel?.overall_score_this_week != null || g?.average_score != null) && (
                  <div className="hidden shrink-0 text-right sm:block">
                    <p className="text-[36px] font-bold leading-none tracking-[-0.04em] text-[color:var(--t1)]">
                      {Math.round(weeklyIntel?.overall_score_this_week ?? g?.average_score ?? 0)}
                    </p>
                    <p className="mt-1 text-[11px] text-[color:var(--t2)]">avg score</p>
                    {((weeklyIntel?.score_delta ?? weekOverWeek.delta) !== 0) && (
                      <p className={cn('mt-1 text-[12px] font-semibold', (weeklyIntel?.score_delta ?? weekOverWeek.delta) > 0 ? 'text-[color:var(--blue)]' : 'text-red-400')}>
                        {(weeklyIntel?.score_delta ?? weekOverWeek.delta) > 0
                          ? `↑ +${Math.round(weeklyIntel?.score_delta ?? weekOverWeek.delta)}`
                          : `↓ ${Math.round(weeklyIntel?.score_delta ?? weekOverWeek.delta)}`} this week
                      </p>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* ── KPI tiles ───────────────────────────────────────────────── */}
            <section aria-label="Summary metrics">
              <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                {[
                  {
                    name: 'Simulations completed',
                    value: String(g?.total_sessions ?? 0),
                    sub: `${periodSessions.length} in selected window`,
                    Icon: Activity,
                    iconShell: 'bg-[color:var(--blue)]/10 text-[color:var(--blue)] ring-1 ring-inset ring-[color:var(--blue)]/20',
                    href: '/training',
                    cta: 'Practice hub',
                  },
                  {
                    name: 'Avg call score',
                    value: periodAvgScore != null ? String(periodAvgScore) : (g?.average_score != null ? String(Math.round(g.average_score)) : '—'),
                    sub: periodScoredCount > 0 ? `Window: ${periodScoredCount} scored` : 'Across scored sessions',
                    Icon: Award,
                    iconShell: 'bg-sky-500/10 text-sky-300 ring-1 ring-inset ring-sky-500/20',
                    href: '/hatch/learn/history',
                    cta: 'Review runs',
                  },
                  {
                    name: 'Total training time',
                    value: totalHours,
                    sub: periodMinutes > 0 ? `${periodMinutes}m in selected window` : 'No time logged in window',
                    Icon: TrendingUp,
                    iconShell: 'bg-[color:var(--blue)]/10 text-[color:var(--blue)] ring-1 ring-inset ring-[color:var(--bb)]',
                    href: '/training',
                    cta: 'Keep going',
                  },
                  {
                    name: 'Team rank',
                    value: g?.rank != null ? `#${g.rank}` : '—',
                    sub: 'On the leaderboard',
                    Icon: Trophy,
                    iconShell: 'bg-[color:var(--blue)]/10 text-[color:var(--blue)] ring-1 ring-inset ring-[color:var(--bb)]',
                    href: '/hatch/learn/leaderboard',
                    cta: 'Leaderboard',
                  },
                ].map((item) => {
                  const Icon = item.Icon;
                  return (
                    <article key={item.name} className={KPI_TILE}>
                      <div className="flex flex-1 flex-col justify-between gap-2 p-5">
                        <div className="flex items-start justify-between gap-3">
                          <dt className="text-[13px] font-medium leading-snug text-[color:var(--t2)]">{item.name}</dt>
                          <div className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl', item.iconShell)} aria-hidden>
                            <Icon className="size-[18px]" strokeWidth={2} />
                          </div>
                        </div>
                        <dd className="text-[clamp(1.75rem,3.4vw,2.25rem)] font-semibold leading-none tracking-[-0.045em] text-[color:var(--t1)] tabular-nums">{item.value}</dd>
                        <span className="text-[11px] text-[color:var(--t2)]">{item.sub}</span>
                      </div>
                      <div className="border-t border-[color:color-mix(in_oklab,white_8%,transparent)]">
                        <Link href={item.href} className="flex items-center justify-end px-5 py-2.5 text-[12px] font-medium text-[color:var(--blue)] transition-colors hover:bg-[color:var(--s2)]">
                          {item.cta} →
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </dl>
            </section>

            {/* ── Practice cadence + score signal (single story) ──────────── */}
            <section aria-label="Practice cadence and score trend" className="space-y-4">
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <div className={cn(SURFACE, 'px-5 pb-5 pt-6 sm:px-6')}>
                  <div className="mb-4 flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[color:var(--blue)]/12 text-[color:var(--blue)]">
                      <CalendarDays className="size-[18px]" aria-hidden />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Practice rhythm</h2>
                      <p className="mt-1 text-[12px] text-[color:var(--t2)]">How often you ran simulations — consistency matters as much as peak scores.</p>
                    </div>
                  </div>
                  <PracticeVolumeChart data={practiceVolume} timeframeLabel={timeframeLabel} />
                </div>

                <div className={cn(SURFACE, 'px-5 pb-5 pt-6 sm:px-6')}>
                  <div className="mb-4 flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/12 text-sky-300">
                      <BarChart3 className="size-[18px]" aria-hidden />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Score signal</h2>
                      <p className="mt-1 text-[12px] text-[color:var(--t2)]">Each bar is one call; the line smooths the last five so you see real improvement, not noise.</p>
                    </div>
                  </div>
                  <ScoreTrendChart series={scoreTrend} />
                </div>
              </div>

              <div className={cn(SURFACE, 'space-y-4 px-5 py-5 sm:px-6')}>
                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[color:var(--t2)]">Calendar-week check</p>
                  <WeekOverWeekStrip wow={weekOverWeek} />
                </div>

                {(weekOverWeek.thisAvg > 0 || weekOverWeek.lastAvg > 0) && (
                  <div className={cn(
                    'rounded-xl border px-4 py-2.5 text-[12px] leading-relaxed',
                    weekOverWeek.delta >= 5 ? 'border-[color:var(--bb)] bg-[color:var(--blue)]/8 text-[color:var(--blue)]'
                      : weekOverWeek.delta > 0 ? 'border-[color:var(--bb)] bg-[color:var(--blue)]/6 text-[color:var(--blue)]'
                      : weekOverWeek.delta < 0 ? 'border-red-500/25 bg-red-500/5 text-red-400'
                      : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)]',
                  )}>
                    {weekOverWeek.delta >= 5 ? `Strong week — up ${weekOverWeek.delta} pts vs last week. Keep the rhythm.`
                      : weekOverWeek.delta > 0 ? `Slight lift (+${weekOverWeek.delta} pts week over week). Add one more focused run.`
                      : weekOverWeek.delta < 0 ? `Down ${Math.abs(weekOverWeek.delta)} pts vs last week — lean on your skill web focus areas.`
                      : 'Flat week vs last week — push volume on your weakest skill to break the plateau.'}
                  </div>
                )}
              </div>
            </section>

            {/* ── Course pathway (learner progress) ───────────────────────── */}
            <section aria-label="Course progress" className={cn(SURFACE, 'px-5 pb-5 pt-6 sm:px-6')}>
              <div className="mb-4 flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[color:var(--blue)]/12 text-[color:var(--blue)]">
                  <Route className="size-[18px]" aria-hidden />
                </div>
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Course pathway</h2>
                  <p className="mt-1 text-[12px] text-[color:var(--t2)]">
                    {progressOverview?.course_title ?? 'Hatch curriculum'} — where you are in modules vs. live simulations above.
                  </p>
                </div>
              </div>
              <CoursePathway modules={progressOverview?.modules ?? []} />
            </section>

            {/* ── Skill web + Skill analysis ────────────────────────────────── */}
            <section aria-label="Skill profile" className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className={cn(SURFACE, 'px-5 pb-5 pt-6 sm:px-6')}>
                <h2 className="mb-1 text-[15px] font-semibold text-[color:var(--t1)]">Skill web</h2>
                <p className="mb-4 text-[12px] text-[color:var(--t2)]">Your communication profile — asymmetric shape shows where to focus</p>
                <SkillRadar data={skillRadarData ?? undefined} loading={skillRadarPending} compact />
              </div>
              <div className={cn(SURFACE, 'px-5 pb-5 pt-6 sm:px-6')}>
                <h2 className="mb-1 text-[15px] font-semibold text-[color:var(--t1)]">Skill analysis</h2>
                <p className="mb-4 text-[12px] text-[color:var(--t2)]">Ranked strengths and growth areas from your scored sessions</p>
                {skillInsights ? (
                  <div className="space-y-5">
                    <div>
                      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t2)]">Top strengths</p>
                      <ul className="space-y-1.5">
                        {skillInsights.strengths.map((s) => (
                          <li key={s.key} className="flex items-center justify-between rounded-lg bg-[color:var(--s2)] px-3 py-2">
                            <span className="text-[12px] text-[color:var(--t1)]">{s.label}</span>
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[color:var(--s3)]">
                                <div className="h-full rounded-full bg-[color:var(--blue)] opacity-70" style={{ width: `${s.score}%` }} />
                              </div>
                              <span className="w-6 text-right text-[12px] font-semibold tabular-nums text-[color:var(--blue)]">{s.score}</span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t2)]">Growth areas</p>
                      <ul className="space-y-1.5">
                        {skillInsights.growth.map((s) => (
                          <li key={s.key} className="flex items-center justify-between rounded-lg bg-[color:var(--s2)] px-3 py-2">
                            <span className="text-[12px] text-[color:var(--t1)]">{s.label}</span>
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[color:var(--s3)]">
                                <div className="h-full rounded-full bg-[color:var(--blue)] opacity-60" style={{ width: `${s.score}%` }} />
                              </div>
                              <span className="w-6 text-right text-[12px] font-semibold tabular-nums text-[color:var(--blue)]/90">{s.score}</span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                    {skillInsights.topTip && (
                      <div className="rounded-lg border border-[color:var(--bb)] bg-[color:var(--blue)]/6 px-3 py-2.5">
                        <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-[color:var(--blue)]">
                          <Target className="size-3.5" />
                          Suggested focus
                        </div>
                        <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">{skillInsights.topTip}</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <EmptyInsight message="Complete a few scored sessions to unlock skill analysis." />
                )}
              </div>
            </section>

            {/* ── AI Insights row ───────────────────────────────────────────── */}
            <section aria-label="AI-driven insights" className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className={cn(SURFACE, 'px-5 pb-5 pt-6 sm:px-6')}>
                <h2 className="mb-1 text-[15px] font-semibold text-[color:var(--t1)]">DISC compatibility</h2>
                <p className="mb-4 text-[12px] text-[color:var(--t2)]">
                  Average score by buyer DISC style on sessions tied to a practice persona — catalog scenarios use D, I, S, or C profiles.
                </p>
                {personaData?.personas?.length ? (
                  <>
                    <PersonaMatrix personas={personaData.personas} />
                    {personaData.personas.length === 1 && (
                      <p className="mt-3 text-[11px] text-[color:var(--t2)]">Run scored practice against other DISC profiles to compare how you show up with each style.</p>
                    )}
                  </>
                ) : (
                  <EmptyInsight message="No DISC breakdown yet. Complete scored practice sessions that use a buyer persona (e.g. catalog scenarios); we group results by Dominant, Influential, Steady, and Conscientious — not by individual names." />
                )}
              </div>

              <div className={cn(SURFACE, 'px-5 pb-5 pt-6 sm:px-6')}>
                <h2 className="mb-1 text-[15px] font-semibold text-[color:var(--t1)]">Friction cloud</h2>
                <p className="mb-4 text-[12px] text-[color:var(--t2)]">Objections that consistently lower your score — hotter = more damaging</p>
                {frictionData?.objections?.length ? (
                  <FrictionCloud objections={frictionData.objections} />
                ) : (
                  <EmptyInsight message="No friction insights yet. Once you have more scored calls, we will highlight which objections are reducing your score most." />
                )}
              </div>

              <div className={cn(SURFACE, 'px-5 pb-5 pt-6 sm:px-6')}>
                <h2 className="mb-1 text-[15px] font-semibold text-[color:var(--t1)]">Golden patterns</h2>
                <p className="mb-4 text-[12px] text-[color:var(--t2)]">Tactics you execute flawlessly — your competitive edge</p>
                {goldenData?.patterns?.length ? (
                  <GoldenPatterns patterns={goldenData.patterns} />
                ) : (
                  <EmptyInsight message="No golden patterns yet. Keep practicing and this section will surface repeatable strengths the AI sees across your calls." />
                )}
              </div>
            </section>

            

          </div>{/* end sn-dashboard-readable */}
        </HatchLearnDashboardShell>
      </AppShell>
    </ProtectedRoute>
  );
}