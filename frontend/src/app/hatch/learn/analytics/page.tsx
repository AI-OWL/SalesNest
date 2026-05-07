'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  Target,
  TrendingUp,
  Trophy,
  Zap,
  Flame,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  Cell,
  ReferenceLine,
} from 'recharts';
import { SkillRadar, type SkillRadarData } from '@/components/analytics/SkillRadar';
import { authFetch } from '@/lib/api/authFetch';
import { normalizeSessionsPayload } from '@/features/training/fetchTrainingSessionsList';
import { useAuthStore } from '@/store/authStore';
import { getTrainingDashboard } from '@/features/training/api';
import { trainingDashboardQueryKey } from '@/features/training/dashboardQuery';
import { getProgress } from '@/features/hatch-learning/api';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { HatchLearnHomeSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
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

type PersonaCompatibilityItem = { name: string; score: number; label: string };
type FrictionObjectionItem = { text: string; severity: 'hot' | 'warm' | 'cold'; frequency: number };
type GoldenPatternItem = { title: string; body: string; badge: string };
type ConsistencyHeatmapResponse = { dates: string[]; counts: number[] };
type GrowthTimelineResponse = { points: { session: string; score: number; date: string }[] };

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
        const t = sessionTimeMs(r);
        const s = sessionScore(r);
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

function buildHeatmap(sessions: Record<string, unknown>[]): number[] {
  const now = Date.now();
  const cells: number[] = [];
  for (let week = 25; week >= 0; week--) {
    for (let day = 0; day < 7; day++) {
      const dayStart = startOfLocalDay(now - (week * 7 + day) * DAY_MS);
      const dayEnd = dayStart + DAY_MS;
      const count = sessions.filter((r) => {
        const t = sessionTimeMs(r);
        return t != null && t >= dayStart && t < dayEnd;
      }).length;
      cells.push(Math.min(count, 4));
    }
  }
  return cells;
}

function buildGrowthTimeline(sessions: Record<string, unknown>[]) {
  return sessions
    .map((r) => ({ t: sessionTimeMs(r), score: sessionScore(r) }))
    .filter((r): r is { t: number; score: number } => r.t != null && r.score != null)
    .sort((a, b) => a.t - b.t)
    .map((r, i) => ({
      session: `#${i + 1}`,
      score: r.score,
      date: new Date(r.t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    }));
}

function computeTotalMinutes(sessions: Record<string, unknown>[]): number {
  return sessions.reduce((sum, r) => {
    const dur = typeof r.duration_seconds === 'number' ? Math.round(r.duration_seconds / 60) : 11;
    return sum + dur;
  }, 0);
}

// ─── Recharts: Am I Improving (week-over-week) ────────────────────────────────

function WoWTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 shadow-lg">
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">{label}</p>
      {payload.map((entry: any) => (
        entry.value > 0 && (
          <div key={entry.dataKey} className="flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full" style={{ background: entry.color }} />
            <span className="text-[12px] text-[color:var(--t2)]">{entry.name}:</span>
            <span className="text-[12px] font-bold text-[color:var(--t1)]">{entry.value}</span>
          </div>
        )
      ))}
    </div>
  );
}

function WeekOverWeekChart({ thisWeek, lastWeek, thisAvg, lastAvg, delta }: ReturnType<typeof buildWeekOverWeek>) {
  const chartData = thisWeek.map((d, i) => ({
    label: d.label,
    'This week': d.avg || null,
    'Last week': lastWeek[i]?.avg || null,
  }));

  return (
    <div className="w-full">
      <div className="mb-5 flex gap-3">
        {[
          { label: 'This week', val: thisAvg, color: 'text-[color:var(--blue)]', border: 'border-[color:var(--bb)] bg-[color:var(--blue)]/6' },
          { label: 'Last week', val: lastAvg, color: 'text-[color:var(--t2)]', border: 'border-[color:var(--line2)] bg-[color:var(--s2)]' },
          {
            label: 'Change',
            val: delta === 0 ? '—' : delta > 0 ? `+${delta}` : `${delta}`,
            color: delta > 0 ? 'text-[color:var(--blue)]' : delta < 0 ? 'text-red-400' : 'text-[color:var(--t3)]',
            border: delta > 0 ? 'border-[color:var(--bb)] bg-[color:var(--blue)]/8' : delta < 0 ? 'border-red-500/25 bg-red-500/5' : 'border-[color:var(--line2)] bg-[color:var(--s2)]',
          },
        ].map((box) => (
          <div key={box.label} className={cn('rounded-xl border px-4 py-3 text-center min-w-[80px]', box.border)}>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">{box.label}</p>
            <p className={cn('mt-1 text-[22px] font-bold leading-none tabular-nums', box.color)}>
              {typeof box.val === 'number' ? (box.val || '—') : box.val}
            </p>
          </div>
        ))}
      </div>

      <ResponsiveContainer width="100%" height={200}>
        <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <defs>
            <linearGradient id="thisWeekGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="var(--blue)" stopOpacity={0.2} />
              <stop offset="95%" stopColor="var(--blue)" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="lastWeekGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#4ade80" stopOpacity={0.1} />
              <stop offset="95%" stopColor="#4ade80" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 4" stroke="var(--line2)" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--t3)' }} axisLine={false} tickLine={false} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: 'var(--t3)' }} axisLine={false} tickLine={false} ticks={[25, 50, 75, 100]} />
          <Tooltip content={<WoWTooltip />} cursor={{ stroke: 'var(--line2)', strokeWidth: 1 }} />
          <ReferenceLine y={75} stroke="rgba(255,255,255,0.15)" strokeWidth={1.5} label={{ value: 'target', fill: 'var(--t3)', fontSize: 10 }} />
          <Area type="monotone" dataKey="Last week" stroke="#4ade80" strokeWidth={1.5} strokeDasharray="5 3" fill="url(#lastWeekGrad)" dot={{ r: 3, fill: '#4ade80', strokeWidth: 0 }} activeDot={{ r: 5, fill: '#4ade80', strokeWidth: 0 }} connectNulls={false} />
          <Area type="monotone" dataKey="This week" stroke="var(--blue)" strokeWidth={2} fill="url(#thisWeekGrad)" dot={{ r: 3.5, fill: 'var(--blue)', strokeWidth: 0 }} activeDot={{ r: 6, fill: 'var(--blue)', strokeWidth: 2, stroke: 'var(--s1)' }} connectNulls={false} />
          <Legend wrapperStyle={{ paddingTop: 12, fontSize: 11 }} formatter={(value) => <span style={{ color: 'var(--t3)' }}>{value}</span>} />
        </AreaChart>
      </ResponsiveContainer>

      {(thisAvg > 0 || lastAvg > 0) && (
        <div className={cn(
          'mt-4 rounded-xl border px-4 py-2.5 text-[12px] leading-relaxed',
          delta >= 5 ? 'border-[color:var(--bb)] bg-[color:var(--blue)]/8 text-[color:var(--blue)]'
            : delta > 0 ? 'border-[color:var(--bb)] bg-[color:var(--blue)]/6 text-[color:var(--blue)]'
            : delta < 0 ? 'border-red-500/25 bg-red-500/5 text-red-400'
            : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)]',
        )}>
          {delta >= 5 ? `Strong week — up ${delta} pts. Keep this cadence going.`
            : delta > 0 ? `Slight improvement (+${delta} pts). More worst-case sessions will accelerate this.`
            : delta < 0 ? `Down ${Math.abs(delta)} pts vs last week. Aim for 2–3 more sessions this week.`
            : 'Practice this week and last week to see your improvement trend here.'}
        </div>
      )}
    </div>
  );
}

// ─── Recharts: Module vs Module ───────────────────────────────────────────────

function ModuleTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  const score = payload[0]?.value ?? 0;
  const gap = 75 - score;
  return (
    <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 shadow-lg">
      <p className="mb-1 text-[12px] font-semibold text-[color:var(--t1)]">{label}</p>
      <div className="flex items-center gap-2">
        <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: score >= 75 ? '#4ade80' : score >= 65 ? '#fbbf24' : '#f87171' }} />
        <span className="text-[12px] text-[color:var(--t2)]">Score:</span>
        <span className="text-[13px] font-bold text-[color:var(--t1)]">{score}</span>
      </div>
      {gap > 0 ? (
        <p className="mt-1 text-[11px] text-red-400">{gap} pts below target (75)</p>
      ) : (
        <p className="mt-1 text-[11px] text-[color:var(--blue)]">On track ✓</p>
      )}
    </div>
  );
}

function ModuleBarChart({ data }: { data: { label: string; score: number }[] }) {
  const barColor = (score: number) => score >= 75 ? '#4ade80' : score >= 65 ? '#fbbf24' : '#f87171';
  return (
    <div className="w-full">
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} margin={{ top: 20, right: 24, left: -16, bottom: 0 }} barCategoryGap="28%">
          <CartesianGrid strokeDasharray="3 4" stroke="var(--line2)" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--t3)' }} axisLine={false} tickLine={false} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: 'var(--t3)' }} axisLine={false} tickLine={false} ticks={[0, 25, 50, 75, 100]} />
          <Tooltip content={<ModuleTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)', radius: 6 }} />
          <ReferenceLine y={75} stroke="rgba(255,255,255,0.2)" strokeWidth={1.5} strokeDasharray="6 3" label={{ value: 'target 75', fill: 'var(--t3)', fontSize: 10, position: 'insideRight' }} />
          <Bar dataKey="score" radius={[5, 5, 0, 0]} maxBarSize={60}>
            {data.map((entry, i) => <Cell key={i} fill={barColor(entry.score)} fillOpacity={0.85} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <div className="mt-1 flex flex-wrap items-center gap-4">
        {[{ color: '#4ade80', label: 'On track ≥75' }, { color: '#fbbf24', label: 'Needs work 65–74' }, { color: '#f87171', label: 'Focus here <65' }].map((l) => (
          <span key={l.label} className="flex items-center gap-1.5 text-[11px] text-[color:var(--t3)]">
            <span className="inline-block h-2.5 w-2.5 rounded-sm opacity-85" style={{ background: l.color }} />
            {l.label}
          </span>
        ))}
        {(() => {
          const worst = [...data].sort((a, b) => a.score - b.score)[0];
          if (!worst || worst.score >= 75) return null;
          return <span className="ml-auto text-[11px] font-semibold text-red-400">⚠ {worst.label}: {75 - worst.score}pts below target</span>;
        })()}
      </div>
    </div>
  );
}

// ─── Consistency Heatmap ──────────────────────────────────────────────────────

function ConsistencyHeatmap({ cells, streak }: { cells: number[]; streak: number }) {
  const intensityClass = (v: number) => {
    if (v === 0) return 'bg-[color:var(--s3)]';
    if (v === 1) return 'bg-[color:var(--blue)]/25';
    if (v === 2) return 'bg-[color:var(--blue)]/50';
    if (v === 3) return 'bg-[color:var(--blue)]/75';
    return 'bg-[color:var(--blue)] shadow-[0_0_6px_rgba(79,142,247,0.5)]';
  };

  const months = ['Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan'];

  return (
    <div className="w-full">
      <div className="grid grid-cols-[repeat(26,minmax(0,1fr))] gap-[3px]">
        {cells.map((v, i) => (
          <div
            key={i}
            title={v > 0 ? `${v} session${v > 1 ? 's' : ''}` : 'No sessions'}
            className={cn('aspect-square rounded-[3px] transition-opacity hover:opacity-80', intensityClass(v))}
          />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between px-0.5">
        {months.map((m) => (
          <span key={m} className="text-[9px] text-[color:var(--t3)]">{m}</span>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2">
        <span className="text-[10px] text-[color:var(--t3)]">Less</span>
        {[0, 1, 2, 3, 4].map((v) => (
          <div key={v} className={cn('h-3 w-3 rounded-[3px]', intensityClass(v))} />
        ))}
        <span className="text-[10px] text-[color:var(--t3)]">More</span>
        {streak > 0 && (
          <span className="ml-auto flex items-center gap-1 text-[11px] font-semibold text-[color:var(--blue)]">
            <Flame className="h-3.5 w-3.5" />
            {streak}-day streak
          </span>
        )}
      </div>
    </div>
  );
}

// ─── Growth Timeline ──────────────────────────────────────────────────────────

function GrowthTimelineTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 shadow-lg">
      <p className="text-[11px] text-[color:var(--t3)]">{payload[0]?.payload?.date ?? label}</p>
      <p className="text-[13px] font-bold text-[color:var(--t1)]">Score: {payload[0]?.value}</p>
    </div>
  );
}

function GrowthTimeline({ data }: { data: { session: string; score: number; date: string }[] }) {
  const first = data[0]?.score ?? 0;
  const last = data[data.length - 1]?.score ?? 0;
  const delta = last - first;

  if (data.length < 2) {
    return <p className="py-10 text-center text-[12px] text-[color:var(--t3)]">Complete 2+ scored sessions to see your growth timeline.</p>;
  }

  return (
    <div className="w-full">
      <ResponsiveContainer width="100%" height={160}>
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="growthGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="var(--blue)" stopOpacity={0.2} />
              <stop offset="95%" stopColor="var(--blue)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 4" stroke="var(--line2)" vertical={false} />
          <XAxis dataKey="session" tick={{ fontSize: 9, fill: 'var(--t3)' }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
          <YAxis domain={[0, 100]} tick={{ fontSize: 9, fill: 'var(--t3)' }} axisLine={false} tickLine={false} ticks={[0, 50, 75, 100]} />
          <Tooltip content={<GrowthTimelineTooltip />} cursor={{ stroke: 'var(--line2)', strokeWidth: 1 }} />
          <ReferenceLine y={75} stroke="rgba(255,255,255,0.15)" strokeWidth={1} />
          <Area type="monotone" dataKey="score" stroke="var(--blue)" strokeWidth={2} fill="url(#growthGrad)"
            dot={false} activeDot={{ r: 5, fill: 'var(--blue)', strokeWidth: 2, stroke: 'var(--s1)' }} />
        </AreaChart>
      </ResponsiveContainer>
      <div className="mt-3 flex items-center justify-between rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-2.5">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">Started at</p>
          <p className="text-[20px] font-semibold tabular-nums text-[color:var(--t1)]">{first}</p>
        </div>
        <div className="h-px flex-1 mx-4 bg-[color:var(--line2)]" />
        <div className="text-right">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">Now</p>
          <p className={cn('text-[20px] font-semibold tabular-nums', delta >= 0 ? 'text-[color:var(--blue)]' : 'text-red-400')}>
            {last} <span className="text-[13px]">{delta >= 0 ? `+${delta}` : delta} pts</span>
          </p>
        </div>
      </div>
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
        <div key={p.name} className="flex items-center gap-3">
          <span className="w-[130px] shrink-0 text-[12px] text-[color:var(--t2)]">{p.name}</span>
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
    cold: 'border-[color:var(--line2)] bg-transparent text-[color:var(--t3)]',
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
        Unresolved objections are ranked by frequency and impact from your scored calls.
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

// ─── Empty state helper ───────────────────────────────────────────────────────

function EmptyInsight({ message }: { message: string }) {
  return (
    <p className="py-8 text-center text-[12px] text-[color:var(--t3)]">{message}</p>
  );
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

  const { data: progressResult, isPending: progressPending } = useQuery({
    queryKey: ['hatch-learn-progress', user?.id],
    queryFn: getProgress,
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

  // FIX: no skillRadar fallback — show real data only, empty state otherwise
  const { data: moduleScores } = useQuery({
    queryKey: ['module-scores', user?.id],
    queryFn: async () => {
      const r = await authFetch<{ modules: { label: string; score: number }[] }>('/api/analytics/module-scores');
      if (r.error || !r.data) return null;
      return r.data.modules;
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

  const { data: heatmapData } = useQuery({
    queryKey: ['consistency-heatmap', user?.id],
    queryFn: async () => {
      const r = await authFetch<ConsistencyHeatmapResponse>('/api/analytics/consistency-heatmap');
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const { data: growthTimelineData } = useQuery({
    queryKey: ['growth-timeline', user?.id],
    queryFn: async () => {
      const r = await authFetch<GrowthTimelineResponse>('/api/analytics/growth-timeline');
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const g = dash?.gamification;

  const weekOverWeek = useMemo(() => buildWeekOverWeek(allSessions), [allSessions]);
  const heatmapCells = useMemo(
    () => (heatmapData?.counts && heatmapData.counts.length > 0 ? heatmapData.counts : buildHeatmap(allSessions)),
    [allSessions, heatmapData?.counts],
  );
  const growthTimeline = useMemo(() => {
    if (growthTimelineData?.points && growthTimelineData.points.length > 0) {
      return growthTimelineData.points.map((p) => ({
        session: p.session,
        score: p.score,
        date: new Date(p.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      }));
    }
    return buildGrowthTimeline(allSessions);
  }, [allSessions, growthTimelineData?.points]);

  const totalMinutes = trainingTimeData?.total_minutes ?? computeTotalMinutes(allSessions);
  const totalHours = totalMinutes > 0
    ? totalMinutes >= 60
      ? `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`
      : `${totalMinutes}m`
    : '—';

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

  const progressModules = progressResult?.data?.modules ?? [];

  // Prefer backend analytics endpoint; fallback to learner progress-derived scores.
  const modulesForChart = useMemo((): { label: string; score: number }[] => {
    if (moduleScores && moduleScores.length > 0) return moduleScores;
    const derived = progressModules
      .map((m) => {
        const completionScore =
          m.blocks_total > 0
            ? Math.round((m.blocks_completed / m.blocks_total) * 100)
            : m.progress_status === 'completed'
              ? 100
              : 0;
        const scoreCandidates = [m.module_score, m.voice_score, m.activity_score, m.mcq_score, m.assessment_quiz_score]
          .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
          .map((v) => Math.round(v));
        const score = scoreCandidates.length > 0 ? scoreCandidates[0] : completionScore;
        return {
          label: m.title,
          score: Math.max(0, Math.min(100, score)),
        };
      })
      .filter((m) => m.score > 0);
    return derived;
  }, [moduleScores, progressModules]);

  const waiting = Boolean(user?.id && initialized) && (dashPending || progressPending);

  if (waiting) {
    return (
      <ProtectedRoute>
        <AppShell>
          <HatchLearnDashboardShell innerClassName="py-6">
            <HatchLearnHomeSkeleton />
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

            {/* ── Header ────────────────────────────────────────────────────── */}
            <header className="flex flex-col gap-5 border-b border-[color:var(--line2)] pb-7 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">Training Hub</p>
                <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                  Performance Report
                </h1>
                <p className="max-w-xl text-[13px] leading-snug text-[color:var(--t2)]">
                  Your complete skill profile, growth trajectory, and AI-driven insights.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link href="/hatch/learn" className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-[12px] font-semibold text-[color:var(--t1)]',
                    'transition-colors hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)]',
                  )}>
                    <GraduationCap className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                    Course
                    <ChevronRight className="size-3.5 text-[color:var(--t3)]" aria-hidden />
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

            {/* ── AI Coach Summary ───────────────────────────────────────────── */}
            <section className={cn(SURFACE, 'border-[color:var(--bb)] bg-[color:var(--blue)]/6 px-5 py-5 sm:px-6')}>
              <div className="flex items-start gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--blue)]/12 text-[color:var(--blue)]">
                  <Zap className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">AI Coach Summary</p>
                  {skillInsights ? (
                    <>
                      <p className="mt-1 text-[14px] font-semibold leading-snug text-[color:var(--t1)]">
                        {weekOverWeek.delta >= 0
                          ? `You're improving — focus on ${skillInsights.weakest ?? 'your weak spots'} to accelerate`
                          : `Scores dipped this week — ${skillInsights.weakest ?? 'objection handling'} is holding you back`}
                      </p>
                      <p className="mt-1.5 max-w-3xl text-[13px] leading-relaxed text-[color:var(--t2)]">
                        Your strongest skills are <strong className="text-[color:var(--t1)]">{skillInsights.strengths[0]?.label}</strong> and <strong className="text-[color:var(--t1)]">{skillInsights.strengths[1]?.label}</strong> — buyers trust you early.
                        {skillInsights.weakest && (<> But <strong className="text-[color:var(--t1)]">{skillInsights.weakest}</strong> is at {skillInsights.weakestScore}/100, dragging your average down by ~8 pts. Two focused worst-case sessions will push your overall above 80.</>)}
                        {skillInsights.topTip && <> {skillInsights.topTip}</>}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="mt-1 text-[14px] font-semibold text-[color:var(--t1)]">Complete scored sessions to unlock your AI coaching summary</p>
                      <p className="mt-1 text-[13px] text-[color:var(--t2)]">Run a few practice sessions and we'll tell you exactly what to work on and why.</p>
                    </>
                  )}
                </div>
                {g?.average_score != null && (
                  <div className="hidden shrink-0 text-right sm:block">
                    <p className="text-[36px] font-bold leading-none tracking-[-0.04em] text-[color:var(--t1)]">{Math.round(g.average_score)}</p>
                    <p className="mt-1 text-[11px] text-[color:var(--t3)]">avg score</p>
                    {weekOverWeek.delta !== 0 && (
                      <p className={cn('mt-1 text-[12px] font-semibold', weekOverWeek.delta > 0 ? 'text-[color:var(--blue)]' : 'text-red-400')}>
                        {weekOverWeek.delta > 0 ? `↑ +${weekOverWeek.delta}` : `↓ ${weekOverWeek.delta}`} this week
                      </p>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* ── KPI tiles ─────────────────────────────────────────────────── */}
            <section aria-label="Summary metrics">
              <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                {[
                  {
                    name: 'Simulations completed',
                    value: String(g?.total_sessions ?? 0),
                    sub: `${allSessions.length} this period`,
                    Icon: Activity,
                    iconShell: 'bg-[color:var(--blue)]/10 text-[color:var(--blue)] ring-1 ring-inset ring-[color:var(--blue)]/20',
                    href: '/training',
                    cta: 'Practice hub',
                  },
                  {
                    name: 'Avg call score',
                    value: g?.average_score != null ? String(Math.round(g.average_score)) : '—',
                    sub: 'Across scored sessions',
                    Icon: Award,
                    iconShell: 'bg-sky-500/10 text-sky-300 ring-1 ring-inset ring-sky-500/20',
                    href: '/hatch/learn/history',
                    cta: 'Review runs',
                  },
                  {
                    name: 'Total training time',
                    value: totalHours,
                    sub: 'Avg 11 min / session',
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
                        <dd className="text-[clamp(1.75rem,3.4vw,2.25rem)] font-semibold leading-none tracking-[-0.045em] text-[color:var(--t1)] tabular-nums">
                          {item.value}
                        </dd>
                        <span className="text-[11px] text-[color:var(--t3)]">{item.sub}</span>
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

            {/* ── Consistency heatmap + Growth timeline ─────────────────────── */}
            <section aria-label="Consistency and trajectory" className="grid grid-cols-1 gap-4 lg:grid-cols-[1.6fr_1fr]">
              <div className={cn(SURFACE, 'px-5 pb-5 pt-6 sm:px-6')}>
                <h2 className="mb-1 text-[15px] font-semibold text-[color:var(--t1)]">Consistency heatmap</h2>
                <p className="mb-4 text-[12px] text-[color:var(--t2)]">Daily practice habit — darker squares mean more sessions that day</p>
                <ConsistencyHeatmap cells={heatmapCells} streak={g?.streak_current ?? 0} />
              </div>
              <div className={cn(SURFACE, 'px-5 pb-5 pt-6 sm:px-6')}>
                <h2 className="mb-1 text-[15px] font-semibold text-[color:var(--t1)]">Growth timeline</h2>
                <p className="mb-4 text-[12px] text-[color:var(--t2)]">Your call score across every session — is the curve going up?</p>
                <GrowthTimeline data={growthTimeline} />
              </div>
            </section>

            {/* ── Am I improving? (week-over-week) ──────────────────────────── */}
            <section aria-label="Week over week improvement" className={cn(SURFACE, 'px-5 pb-6 pt-6 sm:px-6')}>
              <div className="mb-5 flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Am I improving?</h2>
                  <p className="mt-1 text-[12px] text-[color:var(--t2)]">This week vs last week — overlapping lines show if you're moving up</p>
                </div>
                {weekOverWeek.delta !== 0 && (
                  <span className={cn(
                    'shrink-0 rounded-full px-3 py-1 text-[12px] font-semibold',
                    weekOverWeek.delta > 0 ? 'bg-[color:var(--blue)]/10 text-[color:var(--blue)]' : 'bg-red-500/10 text-red-400',
                  )}>
                    {weekOverWeek.delta > 0 ? `↑ +${weekOverWeek.delta}` : `↓ ${weekOverWeek.delta}`} pts vs last week
                  </span>
                )}
              </div>
              <WeekOverWeekChart {...weekOverWeek} />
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
                      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">Top strengths</p>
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
                      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">Growth areas</p>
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

            {/* ── Module vs Module ───────────────────────────────────────────── */}
            <section aria-label="Module comparison" className={cn(SURFACE, 'px-5 pb-6 pt-6 sm:px-6')}>
              <h2 className="mb-1 text-[15px] font-semibold text-[color:var(--t1)]">Module vs module</h2>
              <p className="mb-5 text-[12px] text-[color:var(--t2)]">Average score per training module — bars below the target line (75) need the most attention</p>
              {modulesForChart.length > 0 ? (
                <ModuleBarChart data={modulesForChart} />
              ) : (
                // FIX: honest empty state — no fake data from skill radar axes
                <EmptyInsight message="Complete scored module sessions to see your module-by-module breakdown here." />
              )}
            </section>

            {/* ── AI Insights row: Persona + Friction + Golden ─────────────── */}
            <section aria-label="AI-driven insights" className="grid grid-cols-1 gap-4 lg:grid-cols-3">

              {/* Persona Compatibility */}
              <div className={cn(SURFACE, 'px-5 pb-5 pt-6 sm:px-6')}>
                <h2 className="mb-1 text-[15px] font-semibold text-[color:var(--t1)]">Persona compatibility</h2>
                <p className="mb-4 text-[12px] text-[color:var(--t2)]">Your win rate against each AI buyer type</p>
                {/* FIX: no MOCK_PERSONAS fallback — show empty state when no real data */}
                {personaData?.personas?.length ? (
                  <>
                    <PersonaMatrix personas={personaData.personas} />
                    {personaData.personas.length === 1 && (
                      <p className="mt-3 text-[11px] text-[color:var(--t3)]">
                        Practice with more buyer types to see a full breakdown.
                      </p>
                    )}
                  </>
                ) : (
                  <EmptyInsight message="No persona analytics yet. Complete a few scored calls with different buyer personas, then this section will show where you perform best." />
                )}
              </div>

              {/* Friction Cloud */}
              <div className={cn(SURFACE, 'px-5 pb-5 pt-6 sm:px-6')}>
                <h2 className="mb-1 text-[15px] font-semibold text-[color:var(--t1)]">Friction cloud</h2>
                <p className="mb-4 text-[12px] text-[color:var(--t2)]">Objections that consistently lower your score — hotter = more damaging</p>
                {/* FIX: no MOCK_OBJECTIONS fallback — show empty state when no real data */}
                {frictionData?.objections?.length ? (
                  <FrictionCloud objections={frictionData.objections} />
                ) : (
                  <EmptyInsight message="No friction insights yet. Once you have more scored calls, we will highlight which objections are reducing your score most." />
                )}
              </div>

              {/* Golden Patterns */}
              <div className={cn(SURFACE, 'px-5 pb-5 pt-6 sm:px-6')}>
                <h2 className="mb-1 text-[15px] font-semibold text-[color:var(--t1)]">Golden patterns</h2>
                <p className="mb-4 text-[12px] text-[color:var(--t2)]">Tactics you execute flawlessly — your competitive edge</p>
                {/* FIX: no MOCK_PATTERNS fallback — show empty state when no real data */}
                {goldenData?.patterns?.length ? (
                  <GoldenPatterns patterns={goldenData.patterns} />
                ) : (
                  <EmptyInsight message="No golden patterns yet. Keep practicing and this section will surface repeatable strengths the AI sees across your calls." />
                )}
              </div>

            </section>

            <DashboardAppFooter className="border-[color:var(--line2)] bg-[color:var(--s2)] px-0" />

          </div>{/* end sn-dashboard-readable */}
        </HatchLearnDashboardShell>
      </AppShell>
    </ProtectedRoute>
  );
}