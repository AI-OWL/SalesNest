'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  Award,
  BarChart2,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Library,
  Users,
} from 'lucide-react';
import { Pie, PieChart, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout/AppShell';
import { DashboardAppFooter } from '@/components/dashboard/DashboardAppFooter';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_PANEL,
} from '@/components/layout/enterprisePageChrome';
import {
  buildMemberViewSeries,
  type ModulesCompletedPoint,
} from '@/components/analytics/ModulesCompletedDualLineChart';
import { AnalyticsScopePicker } from '@/components/analytics/AnalyticsScopePicker';
import { ModulesCompletedInteractiveCard } from '@/components/analytics/ModulesCompletedInteractiveCard';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { MultiSeriesBarBig, type GroupedBarChartDataPoint } from '@/components/ui/multi-series-bar-big';
import { ProgramTrendExplorer } from '@/components/analytics/ProgramTrendExplorer';
import { CourseModuleJourneyCard } from '@/components/analytics/CourseModuleJourneyCard';

// ── Mock data (program analytics — replace with API when ready) ─────────────

const TIMEFRAMES = [
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: '90d', label: 'Last 90 days' },
] as const;

const TEAMS = [
  { id: 'engineering', label: 'Engineering' },
  { id: 'sales', label: 'Sales' },
  { id: 'cs', label: 'Customer Success' },
] as const;

type TimeframeId = (typeof TIMEFRAMES)[number]['id'];
type TeamId = (typeof TEAMS)[number]['id'];

type MemberStatus = 'on_track' | 'watch' | 'stalled';

const MEMBERS: {
  teamId: TeamId;
  name: string;
  lastActive: string;
  status: MemberStatus;
  completionPct: number;
}[] = [
  { teamId: 'engineering', name: 'Alex Rivera', lastActive: '2h ago', status: 'on_track', completionPct: 92 },
  { teamId: 'engineering', name: 'Jordan Lee', lastActive: 'Yesterday', status: 'watch', completionPct: 64 },
  { teamId: 'engineering', name: 'Sam Patel', lastActive: '3d ago', status: 'stalled', completionPct: 38 },
  { teamId: 'engineering', name: 'Taylor Kim', lastActive: '5h ago', status: 'on_track', completionPct: 88 },
  { teamId: 'engineering', name: 'Morgan Chen', lastActive: '1w ago', status: 'watch', completionPct: 55 },
  { teamId: 'sales', name: 'Riley Brooks', lastActive: '1h ago', status: 'on_track', completionPct: 95 },
  { teamId: 'sales', name: 'Casey Wu', lastActive: '4h ago', status: 'on_track', completionPct: 81 },
  { teamId: 'sales', name: 'Jamie Fox', lastActive: '2d ago', status: 'stalled', completionPct: 42 },
  { teamId: 'cs', name: 'Drew Avery', lastActive: '6h ago', status: 'watch', completionPct: 70 },
  { teamId: 'cs', name: 'Skyler Moore', lastActive: '1d ago', status: 'on_track', completionPct: 86 },
];

const MODULES_BY_TEAM: Record<
  TeamId,
  { courseTitle: string; overallCompletion: number; modules: FunnelModule[] }
> = {
  engineering: {
    courseTitle: 'Intro to Data Security',
    overallCompletion: 78,
    modules: [
      {
        id: '1',
        title: 'Module 1: The Basics',
        startPct: 100,
        avgMin: 14,
        avgScore: 81,
        friction: null,
        dropToNext: 12,
      },
      {
        id: '2',
        title: 'Module 2: Threat landscape',
        startPct: 88,
        avgMin: 22,
        avgScore: 76,
        friction: null,
        dropToNext: 18,
      },
      {
        id: '3',
        title: 'Module 3: Controls in practice',
        startPct: 72,
        avgMin: 31,
        avgScore: 68,
        friction: 'high',
        dropToNext: 45,
      },
      {
        id: '4',
        title: 'Module 4: Certification prep',
        startPct: 40,
        avgMin: 26,
        avgScore: 74,
        friction: null,
        dropToNext: null,
      },
    ],
  },
  sales: {
    courseTitle: 'Enterprise discovery & demos',
    overallCompletion: 84,
    modules: [
      {
        id: '1',
        title: 'Module 1: Discovery fundamentals',
        startPct: 100,
        avgMin: 11,
        avgScore: 86,
        friction: null,
        dropToNext: 8,
      },
      {
        id: '2',
        title: 'Module 2: Demo storytelling',
        startPct: 92,
        avgMin: 18,
        avgScore: 82,
        friction: null,
        dropToNext: 14,
      },
      {
        id: '3',
        title: 'Module 3: Objection patterns',
        startPct: 79,
        avgMin: 24,
        avgScore: 77,
        friction: 'high',
        dropToNext: 22,
      },
      {
        id: '4',
        title: 'Module 4: Mutual close plan',
        startPct: 62,
        avgMin: 19,
        avgScore: 80,
        friction: null,
        dropToNext: null,
      },
    ],
  },
  cs: {
    courseTitle: 'Customer health & renewals',
    overallCompletion: 71,
    modules: [
      {
        id: '1',
        title: 'Module 1: Signals & health scores',
        startPct: 100,
        avgMin: 13,
        avgScore: 79,
        friction: null,
        dropToNext: 15,
      },
      {
        id: '2',
        title: 'Module 2: Renewal conversations',
        startPct: 85,
        avgMin: 20,
        avgScore: 73,
        friction: null,
        dropToNext: 28,
      },
      {
        id: '3',
        title: 'Module 3: Expansion plays',
        startPct: 61,
        avgMin: 27,
        avgScore: 69,
        friction: 'high',
        dropToNext: 36,
      },
      {
        id: '4',
        title: 'Module 4: Executive business review',
        startPct: 39,
        avgMin: 23,
        avgScore: 75,
        friction: null,
        dropToNext: null,
      },
    ],
  },
};

type FunnelModule = {
  id: string;
  title: string;
  startPct: number;
  avgMin: number;
  avgScore: number;
  friction: 'high' | null;
  dropToNext: number | null;
};

/** Rich series for wireframe-style chart + per-rep attribution in tooltips */
const MODULES_CHART_BY_TF: Record<TimeframeId, ModulesCompletedPoint[]> = {
  '7d': [
    {
      label: 'Mon',
      completed: 12,
      benchmark: 14,
      byRep: [
        { name: 'Alex Rivera', modules: 5 },
        { name: 'Jordan Lee', modules: 4 },
        { name: 'Taylor Kim', modules: 3 },
      ],
    },
    {
      label: 'Tue',
      completed: 18,
      benchmark: 15,
      byRep: [
        { name: 'Alex Rivera', modules: 7 },
        { name: 'Sam Patel', modules: 6 },
        { name: 'Morgan Chen', modules: 5 },
      ],
    },
    {
      label: 'Wed',
      completed: 15,
      benchmark: 16,
      byRep: [
        { name: 'Taylor Kim', modules: 6 },
        { name: 'Jordan Lee', modules: 5 },
        { name: 'Alex Rivera', modules: 4 },
      ],
    },
    {
      label: 'Thu',
      completed: 22,
      benchmark: 17,
      byRep: [
        { name: 'Alex Rivera', modules: 9 },
        { name: 'Taylor Kim', modules: 8 },
        { name: 'Jordan Lee', modules: 5 },
      ],
    },
    {
      label: 'Fri',
      completed: 28,
      benchmark: 18,
      byRep: [
        { name: 'Alex Rivera', modules: 10 },
        { name: 'Taylor Kim', modules: 9 },
        { name: 'Morgan Chen', modules: 6 },
        { name: 'Jordan Lee', modules: 3 },
      ],
    },
    {
      label: 'Sat',
      completed: 9,
      benchmark: 12,
      byRep: [
        { name: 'Sam Patel', modules: 4 },
        { name: 'Morgan Chen', modules: 3 },
        { name: 'Jordan Lee', modules: 2 },
      ],
    },
    {
      label: 'Sun',
      completed: 11,
      benchmark: 12,
      byRep: [
        { name: 'Taylor Kim', modules: 5 },
        { name: 'Alex Rivera', modules: 4 },
        { name: 'Morgan Chen', modules: 2 },
      ],
    },
  ],
  '30d': [
    {
      label: 'W1',
      completed: 42,
      benchmark: 40,
      byRep: [
        { name: 'Alex Rivera', modules: 14 },
        { name: 'Jordan Lee', modules: 11 },
        { name: 'Taylor Kim', modules: 10 },
        { name: 'Morgan Chen', modules: 7 },
      ],
    },
    {
      label: 'W2',
      completed: 58,
      benchmark: 44,
      byRep: [
        { name: 'Alex Rivera', modules: 18 },
        { name: 'Taylor Kim', modules: 16 },
        { name: 'Jordan Lee', modules: 12 },
        { name: 'Sam Patel', modules: 8 },
        { name: 'Morgan Chen', modules: 4 },
      ],
    },
    {
      label: 'W3',
      completed: 51,
      benchmark: 46,
      byRep: [
        { name: 'Taylor Kim', modules: 15 },
        { name: 'Alex Rivera', modules: 14 },
        { name: 'Jordan Lee', modules: 11 },
        { name: 'Morgan Chen', modules: 8 },
        { name: 'Sam Patel', modules: 3 },
      ],
    },
    {
      label: 'W4',
      completed: 67,
      benchmark: 48,
      byRep: [
        { name: 'Alex Rivera', modules: 22 },
        { name: 'Taylor Kim', modules: 18 },
        { name: 'Jordan Lee', modules: 14 },
        { name: 'Morgan Chen', modules: 9 },
        { name: 'Sam Patel', modules: 4 },
      ],
    },
  ],
  '90d': [
    {
      label: 'Jan',
      completed: 118,
      benchmark: 110,
      byRep: [
        { name: 'Alex Rivera', modules: 38 },
        { name: 'Taylor Kim', modules: 32 },
        { name: 'Jordan Lee', modules: 28 },
        { name: 'Morgan Chen', modules: 14 },
        { name: 'Sam Patel', modules: 6 },
      ],
    },
    {
      label: 'Feb',
      completed: 142,
      benchmark: 125,
      byRep: [
        { name: 'Alex Rivera', modules: 44 },
        { name: 'Taylor Kim', modules: 40 },
        { name: 'Jordan Lee', modules: 34 },
        { name: 'Morgan Chen', modules: 18 },
        { name: 'Sam Patel', modules: 6 },
      ],
    },
    {
      label: 'Mar',
      completed: 165,
      benchmark: 138,
      byRep: [
        { name: 'Taylor Kim', modules: 48 },
        { name: 'Alex Rivera', modules: 46 },
        { name: 'Jordan Lee', modules: 38 },
        { name: 'Morgan Chen', modules: 24 },
        { name: 'Sam Patel', modules: 9 },
      ],
    },
    {
      label: 'Apr',
      completed: 189,
      benchmark: 150,
      byRep: [
        { name: 'Alex Rivera', modules: 56 },
        { name: 'Taylor Kim', modules: 52 },
        { name: 'Jordan Lee', modules: 42 },
        { name: 'Morgan Chen', modules: 28 },
        { name: 'Sam Patel', modules: 11 },
      ],
    },
  ],
};

/** When the mock series uses engineering names, remap `byRep` for other teams so filters stay coherent. */
function distributeModulesAcrossTeam(total: number, names: string[]): ModulesCompletedPoint['byRep'] {
  if (!names.length) return [];
  const n = names.length;
  const base = Math.floor(total / n);
  const rem = total - base * n;
  return names.map((name, idx) => ({
    name,
    modules: base + (idx < rem ? 1 : 0),
  }));
}

const PRACTICE_VS_TARGET: Record<TimeframeId, { label: string; sessions: number; target: number }[]> = {
  '7d': [
    { label: 'M', sessions: 28, target: 32 },
    { label: 'T', sessions: 34, target: 32 },
    { label: 'W', sessions: 31, target: 32 },
    { label: 'T', sessions: 40, target: 32 },
    { label: 'F', sessions: 36, target: 32 },
    { label: 'S', sessions: 18, target: 24 },
    { label: 'S', sessions: 20, target: 24 },
  ],
  '30d': [
    { label: 'W1', sessions: 118, target: 128 },
    { label: 'W2', sessions: 132, target: 128 },
    { label: 'W3', sessions: 124, target: 128 },
    { label: 'W4', sessions: 141, target: 128 },
  ],
  '90d': [
    { label: 'M1', sessions: 420, target: 400 },
    { label: 'M2', sessions: 458, target: 400 },
    { label: 'M3', sessions: 512, target: 440 },
  ],
};

/** Donut segments — aligned to workspace accent + semantic tokens */
const LEARNING_MIX = [
  { name: 'Video lessons', value: 38, fill: 'var(--blue)' },
  { name: 'AI practice', value: 32, fill: 'var(--g)' },
  { name: 'Reading & quizzes', value: 22, fill: 'color-mix(in oklab, var(--t2) 75%, var(--t1) 25%)' },
  { name: 'Live workshops', value: 8, fill: 'var(--a)' },
] as const;

const METRIC_KEYS = ['completion', 'velocity', 'quality', 'retention'] as const;
type MetricKey = (typeof METRIC_KEYS)[number];

const METRIC_SERIES: Record<
  MetricKey,
  { label: string; suffix: string; points: { label: string; v: number }[] }
> = {
  completion: {
    label: 'Course completion %',
    suffix: '%',
    points: [
      { label: 'Apr 4', v: 62 },
      { label: 'Apr 11', v: 66 },
      { label: 'Apr 18', v: 71 },
      { label: 'Apr 25', v: 74 },
      { label: 'Apr 29', v: 78 },
    ],
  },
  velocity: {
    label: 'Modules / rep / week',
    suffix: '',
    points: [
      { label: 'Apr 1', v: 1.8 },
      { label: 'Apr 8', v: 2.1 },
      { label: 'Apr 15', v: 2.0 },
      { label: 'Apr 22', v: 2.4 },
      { label: 'Apr 29', v: 2.6 },
    ],
  },
  quality: {
    label: 'Avg rubric score',
    suffix: '',
    points: [
      { label: 'Apr 1', v: 71 },
      { label: 'Apr 8', v: 73 },
      { label: 'Apr 15', v: 76 },
      { label: 'Apr 22', v: 78 },
      { label: 'Apr 29', v: 79 },
    ],
  },
  retention: {
    label: '7d return rate %',
    suffix: '%',
    points: [
      { label: 'Apr 1', v: 54 },
      { label: 'Apr 8', v: 57 },
      { label: 'Apr 15', v: 61 },
      { label: 'Apr 22', v: 63 },
      { label: 'Apr 29', v: 66 },
    ],
  },
};

function statusDotClass(status: MemberStatus) {
  if (status === 'on_track') return 'bg-[color:var(--g)] shadow-[0_0_0_2px_color-mix(in_oklab,var(--g)_35%,transparent)]';
  if (status === 'watch') return 'bg-[color:var(--a)] shadow-[0_0_0_2px_color-mix(in_oklab,var(--a)_35%,transparent)]';
  return 'bg-[color:var(--r)] shadow-[0_0_0_2px_color-mix(in_oklab,var(--r)_35%,transparent)]';
}

const SURFACE_PANEL = ENTERPRISE_SURFACE_PANEL;
const KPI_TILE = cn(
  'isolate flex min-h-[152px] min-w-0 flex-col overflow-hidden',
  'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)]',
  'shadow-[0_2px_12px_rgba(0,0,0,0.22)]',
  'transition-[transform,border-color,box-shadow] duration-200',
  'motion-safe:hover:-translate-y-px',
  'hover:border-[color:rgba(255,255,255,0.12)] hover:shadow-[0_4px_18px_rgba(0,0,0,0.28)]',
);
function practiceVolumeToGroupedData(
  rows: { label: string; sessions: number; target: number }[],
): GroupedBarChartDataPoint[] {
  return rows.map((r) => ({
    key: r.label,
    data: [
      { key: 'Sessions', data: r.sessions },
      { key: 'Target', data: r.target },
    ],
  }));
}

function kpiForTeam(team: TeamId, tf: TimeframeId) {
  const mult = tf === '7d' ? 0.28 : tf === '30d' ? 1 : 2.85;
  const base = team === 'sales' ? 1.08 : team === 'cs' ? 0.94 : 1;
  return {
    activeLearners: Math.round(48 * mult * base),
    modulesDone: Math.round(312 * mult * base),
    avgScore: Math.round((76 + (team === 'engineering' ? 2 : 0)) * 10) / 10,
    atRisk: Math.max(1, Math.round(6 * base)),
  };
}

function kpiForScope(team: TeamId, tf: TimeframeId, memberName: string | null) {
  const teamKpi = kpiForTeam(team, tf);
  if (!memberName) return teamKpi;
  const m = MEMBERS.find((x) => x.teamId === team && x.name === memberName);
  if (!m) return teamKpi;
  const n = Math.max(2, MEMBERS.filter((x) => x.teamId === team).length);
  const share = 1 / n;
  return {
    activeLearners: 1,
    modulesDone: Math.max(8, Math.round(teamKpi.modulesDone * share)),
    avgScore: Math.round((68 + m.completionPct * 0.26) * 10) / 10,
    atRisk: m.status === 'stalled' || m.status === 'watch' ? 1 : 0,
  };
}

function funnelForMember(team: TeamId, memberCompletion: number) {
  const base = MODULES_BY_TEAM[team];
  const k = 0.62 + memberCompletion / 220;
  return {
    ...base,
    overallCompletion: memberCompletion,
    modules: base.modules.map((mod) => ({
      ...mod,
      startPct: Math.min(100, Math.round(mod.startPct * k)),
      avgScore: Math.min(
        96,
        Math.max(52, Math.round(mod.avgScore + (memberCompletion > 82 ? 3 : memberCompletion < 50 ? -6 : 0))),
      ),
    })),
  };
}

// ── UI ──────────────────────────────────────────────────────────────────────

export default function LearningAnalyticsClient() {
  const [timeframe, setTimeframe] = useState<TimeframeId>('30d');
  const [teamId, setTeamId] = useState<TeamId>('engineering');
  /** When set, analytics narrow to this person (must belong to `teamId`). */
  const [scopeMemberName, setScopeMemberName] = useState<string | null>(null);
  const [memberSegment, setMemberSegment] = useState<'all' | 'at_risk' | 'completed'>('all');
  const [programMetric, setProgramMetric] = useState<MetricKey>('completion');

  const teamLabel = TEAMS.find((t) => t.id === teamId)?.label ?? 'Team';

  const memberRecord = useMemo(
    () =>
      scopeMemberName
        ? MEMBERS.find((m) => m.teamId === teamId && m.name === scopeMemberName) ?? null
        : null,
    [teamId, scopeMemberName],
  );

  const funnel = useMemo(() => {
    if (!memberRecord) return MODULES_BY_TEAM[teamId];
    return funnelForMember(teamId, memberRecord.completionPct);
  }, [teamId, memberRecord]);

  const kpis = useMemo(
    () => kpiForScope(teamId, timeframe, scopeMemberName),
    [teamId, timeframe, scopeMemberName],
  );

  const filteredMembers = useMemo(() => {
    const list = MEMBERS.filter((m) => m.teamId === teamId);
    const scoped = scopeMemberName ? list.filter((m) => m.name === scopeMemberName) : list;
    if (memberSegment === 'all') return scoped;
    if (memberSegment === 'at_risk')
      return scoped.filter((m) => m.status === 'watch' || m.status === 'stalled');
    return scoped.filter((m) => m.status === 'on_track');
  }, [teamId, memberSegment, scopeMemberName]);

  const teamCompletion = useMemo(() => {
    if (memberRecord) return memberRecord.completionPct;
    const list = MEMBERS.filter((m) => m.teamId === teamId);
    if (!list.length) return 0;
    return Math.round(list.reduce((s, m) => s + m.completionPct, 0) / list.length);
  }, [teamId, memberRecord]);

  const rosterNames = useMemo(
    () =>
      [...MEMBERS.filter((m) => m.teamId === teamId).map((m) => m.name)].sort((a, b) => a.localeCompare(b)),
    [teamId],
  );

  const moduleChartBase = useMemo(() => {
    const raw = MODULES_CHART_BY_TF[timeframe];
    if (teamId === 'engineering') return raw;
    if (!rosterNames.length) return raw;
    return raw.map((p) => ({
      ...p,
      byRep: distributeModulesAcrossTeam(p.completed, rosterNames),
    }));
  }, [timeframe, teamId, rosterNames]);

  const moduleChartSeries = useMemo(
    () => buildMemberViewSeries(moduleChartBase, scopeMemberName),
    [moduleChartBase, scopeMemberName],
  );

  const chartPrimaryLabel = scopeMemberName
    ? `${scopeMemberName.split(/\s+/)[0] ?? scopeMemberName} · modules`
    : 'Modules completed';
  const chartSecondaryLabel = scopeMemberName ? 'Cohort avg / rep' : 'Program pace';
  const chartHelperText = scopeMemberName
    ? 'Hover a period to compare pace'
    : 'Hover a point for per-rep breakdown';

  const practiceData = useMemo(() => {
    const raw = PRACTICE_VS_TARGET[timeframe].map((d) => ({ ...d }));
    if (!memberRecord) return raw;
    const n = Math.max(2, MEMBERS.filter((m) => m.teamId === teamId).length);
    const f = 1 / n;
    return raw.map((d) => ({
      ...d,
      sessions: Math.max(1, Math.round(d.sessions * f)),
      target: Math.max(1, Math.round(d.target * f)),
    }));
  }, [timeframe, memberRecord, teamId]);

  const practiceGroupedBarData = useMemo(
    () => practiceVolumeToGroupedData(practiceData),
    [practiceData],
  );

  const programTrendSeries = useMemo(() => {
    if (!memberRecord) return METRIC_SERIES;
    const bias = memberRecord.completionPct > 82 ? 1.045 : memberRecord.completionPct < 52 ? 0.93 : 1;
    const keys = [...METRIC_KEYS];
    return Object.fromEntries(
      keys.map((k) => [
        k,
        {
          ...METRIC_SERIES[k],
          points: METRIC_SERIES[k].points.map((p) => ({
            ...p,
            v: Math.round(p.v * bias * 100) / 100,
          })),
        },
      ]),
    ) as typeof METRIC_SERIES;
  }, [memberRecord]);

  const learningMixData = useMemo(() => {
    if (!memberRecord) return [...LEARNING_MIX];
    const lean = (memberRecord.completionPct - 70) / 120;
    const next = LEARNING_MIX.map((s, i) => {
      let v = s.value;
      if (i === 1) v += Math.round(lean * 10);
      if (i === 2) v -= Math.round(lean * 6);
      return { ...s, value: Math.max(5, Math.min(52, v)) };
    });
    const sum = next.reduce((a, b) => a + b.value, 0);
    return next.map((s) => ({ ...s, value: Math.round((s.value / sum) * 100) }));
  }, [memberRecord]);

  return (
    <ProtectedRoute>
      <AppShell enterpriseFrame>
        <div className={cn('flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
          <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>
            {/* Header — rhythm matches WorkspacePageHeader */}
            <header className="flex flex-col gap-6 border-b border-[color:var(--line2)] pb-8 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--t2)]">Program</p>
                <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                  Learning Analytics
                </h1>
                <p className="max-w-xl text-[13px] font-normal leading-snug tracking-[-0.01em] text-[color:var(--t2)]">
                  Completion, cohort health, and where learners stall — designed for calm scanning, then drill-down.
                </p>
                {memberRecord ? (
                  <p className="text-[12px] font-medium text-[color:var(--blue)]">
                    Showing analytics for{' '}
                    <span className="text-[color:var(--t1)]">{memberRecord.name}</span>
                    <span className="text-[color:var(--t2)]"> · {teamLabel}</span>
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link
                    href="/analytics/skills"
                    className={cn(
                      'inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-[12px] font-semibold text-[color:var(--t1)]',
                      'transition-colors duration-200 hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)]',
                    )}
                  >
                    <BarChart2 className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                    Skill radar
                    <ChevronRight className="size-3.5 text-[color:var(--t3)]" aria-hidden />
                  </Link>
                  <Link
                    href="/team"
                    className="inline-flex h-9 items-center rounded-[10px] px-3 text-[12px] font-semibold text-[color:var(--t2)] transition-colors duration-200 hover:bg-white/[0.05] hover:text-[color:var(--t1)]"
                  >
                    Team practice
                  </Link>
                </div>
              </div>
              <div className="flex w-full shrink-0 flex-col gap-2.5 sm:w-auto sm:flex-row sm:items-center sm:justify-end">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-9 w-full min-w-[168px] justify-between rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-[13px] font-medium text-[color:var(--t1)] shadow-none hover:bg-[color:color-mix(in_oklab,var(--s3)_50%,var(--s2)_50%)] sm:w-[188px]"
                      aria-label="Timeframe"
                    >
                      <span className="truncate">
                        {TIMEFRAMES.find((t) => t.id === timeframe)?.label ?? 'Timeframe'}
                      </span>
                      <ChevronDown className="size-4 shrink-0 opacity-60" aria-hidden />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-[188px]">
                    <DropdownMenuRadioGroup
                      value={timeframe}
                      onValueChange={(v) => setTimeframe(v as TimeframeId)}
                    >
                      {TIMEFRAMES.map((t) => (
                        <DropdownMenuRadioItem key={t.id} value={t.id}>
                          {t.label}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
                <AnalyticsScopePicker
                  teams={[...TEAMS]}
                  members={MEMBERS.map((m) => ({ teamId: m.teamId, name: m.name }))}
                  teamId={teamId}
                  memberName={scopeMemberName}
                  onScopeChange={({ teamId: nextTeam, memberName: nextMember }) => {
                    setTeamId(nextTeam as TeamId);
                    setScopeMemberName(nextMember);
                  }}
                  className="sm:w-[min(100%,280px)]"
                />
              </div>
            </header>

            {/* 1 — KPI cards (workspace KPI tile language) */}
            <section aria-label="Summary metrics">
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
                {[
                  {
                    name: memberRecord ? 'Learners in scope' : 'Active learners',
                    value: String(kpis.activeLearners),
                    change: '+4.2%',
                    deltaClass: 'text-[color:var(--g)]',
                    href: '/team',
                    cta: 'View roster',
                    Icon: Users,
                    iconShell: 'bg-sky-500/10 text-sky-300 ring-1 ring-inset ring-sky-500/20',
                  },
                  {
                    name: 'Modules completed',
                    value: kpis.modulesDone.toLocaleString(),
                    change: '+12%',
                    deltaClass: 'text-[color:var(--g)]',
                    href: '/library',
                    cta: 'Open library',
                    Icon: Library,
                    iconShell: 'bg-violet-500/10 text-violet-200 ring-1 ring-inset ring-violet-500/25',
                  },
                  {
                    name: 'Avg rubric score',
                    value: String(kpis.avgScore),
                    change: '+1.4',
                    deltaClass: 'text-[color:var(--g)]',
                    href: '/analytics/skills',
                    cta: 'Skill detail',
                    Icon: Award,
                    iconShell: 'bg-white/[0.06] text-[color:var(--t2)] ring-1 ring-inset ring-[color:var(--line2)]',
                  },
                  {
                    name: memberRecord ? 'At-risk (scope)' : 'At-risk learners',
                    value: String(kpis.atRisk),
                    change: '−2 vs last period',
                    deltaClass: 'text-[color:color-mix(in_oklab,var(--g)_88%,var(--a)_12%)]',
                    href: '/team',
                    cta: 'Coach focus',
                    Icon: Activity,
                    iconShell: 'bg-orange-500/10 text-orange-200 ring-1 ring-inset ring-orange-400/25',
                  },
                ].map((item) => {
                  const Icon = item.Icon;
                  return (
                    <article key={item.name} className={KPI_TILE}>
                      <div className="flex flex-1 flex-col justify-between gap-3 p-5">
                        <div className="flex items-start justify-between gap-3">
                          <dt className="min-w-0 flex-1 text-[13px] font-medium leading-snug tracking-[-0.02em] text-[color:var(--t2)]">
                            {item.name}
                          </dt>
                          <div
                            className={cn(
                              'flex size-9 shrink-0 items-center justify-center rounded-xl',
                              item.iconShell,
                            )}
                            aria-hidden
                          >
                            <Icon className="size-[18px]" strokeWidth={2} />
                          </div>
                        </div>
                        <div className="flex flex-wrap items-baseline gap-2.5">
                          <dd className="text-[clamp(1.75rem,3.4vw,2.25rem)] font-semibold leading-[1.05] tracking-[-0.045em] text-[color:var(--t1)] [font-variant-numeric:tabular-nums]">
                            {item.value}
                          </dd>
                          <span
                            className={cn(
                              'inline-flex shrink-0 items-center rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold tabular-nums ring-1 ring-inset ring-[color:var(--line2)]',
                              item.deltaClass,
                            )}
                          >
                            {item.change}
                          </span>
                        </div>
                      </div>
                      <div className="border-t border-[color:color-mix(in_oklab,white_10%,transparent)]">
                        <Link
                          href={item.href}
                          className="flex items-center justify-end px-5 py-3 text-[13px] font-medium text-[color:var(--blue)] transition-colors duration-200 hover:bg-white/[0.04]"
                        >
                          {item.cta} →
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </dl>
            </section>

            {/* 2 — Modules over time */}
            <section aria-label="Modules completed over time">
              <ModulesCompletedInteractiveCard
                surfaceClassName={SURFACE_PANEL}
                title="Modules completed over time"
                timeframe={timeframe}
                onTimeframeChange={setTimeframe}
                timeframeSubtitle={`Rolling total for ${TIMEFRAMES.find((t) => t.id === timeframe)?.label.toLowerCase() ?? 'the selected period'}.`}
                points={moduleChartSeries}
                primaryLabel={chartPrimaryLabel}
                secondaryLabel={chartSecondaryLabel}
                helperText={chartHelperText}
              />
            </section>

            {/* 3 — Team health + funnel */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
              <section className="lg:col-span-4" aria-label="Team health">
                <div className={cn(SURFACE_PANEL, 'flex h-full flex-col px-5 pb-5 pt-6 sm:px-6')}>
                  <div className="mb-5 flex items-baseline justify-between gap-3 border-b border-[color:var(--line2)] pb-4">
                    <div className="min-w-0">
                      <h2 className="text-[15px] font-semibold leading-tight text-[color:var(--t1)]">
                        {memberRecord ? memberRecord.name : `Team: ${teamLabel}`}
                      </h2>
                      <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">
                        {memberRecord ? 'Individual completion pulse' : 'Cohort completion pulse'}
                      </p>
                    </div>
                    <span className="shrink-0 text-[26px] font-semibold tabular-nums tracking-[-0.03em] text-[color:var(--t1)]">
                      {teamCompletion}%
                    </span>
                  </div>
                  {!memberRecord ? (
                    <div
                      className="mb-4 flex gap-6 border-b border-[color:var(--line2)] text-[12px] font-medium"
                      role="tablist"
                      aria-label="Filter members"
                    >
                      {(
                        [
                          { id: 'all' as const, label: 'All members' },
                          { id: 'at_risk' as const, label: 'At risk' },
                          { id: 'completed' as const, label: 'Completed' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={memberSegment === tab.id}
                          onClick={() => setMemberSegment(tab.id)}
                          className={cn(
                            '-mb-px border-b-2 border-transparent pb-3 transition-colors duration-200',
                            memberSegment === tab.id
                              ? 'border-[color:var(--blue)] text-[color:var(--t1)]'
                              : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                          )}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="mb-4 border-b border-[color:var(--line2)] pb-3 text-[12px] text-[color:var(--t2)]">
                      This learner only
                    </p>
                  )}
                  <ul className="divide-y divide-[color:color-mix(in_oklab,white_8%,transparent)]">
                    {filteredMembers.map((m) => (
                      <li key={m.name}>
                        <button
                          type="button"
                          className="flex w-full items-center gap-3 py-3 text-left transition-colors duration-200 hover:bg-white/[0.03] sm:px-1"
                        >
                          <span
                            className={cn('size-2 shrink-0 rounded-full', statusDotClass(m.status))}
                            title={m.status.replace('_', ' ')}
                            aria-hidden
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block text-[13px] font-medium text-[color:var(--t1)]">{m.name}</span>
                            <span className="mt-0.5 block text-[11px] text-[color:var(--t3)]">
                              Last active {m.lastActive}
                            </span>
                          </span>
                          <span className="shrink-0 text-[12px] font-semibold tabular-nums text-[color:var(--t1)]">
                            {m.completionPct}%
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>

              <section className="lg:col-span-8" aria-label="Module journey">
                <CourseModuleJourneyCard
                  surfaceClassName={SURFACE_PANEL}
                  courseTitle={funnel.courseTitle}
                  overallCompletion={funnel.overallCompletion}
                  modules={funnel.modules}
                />
              </section>
            </div>

            {/* 4 — Donut + practice vs target */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
              <section aria-label="Learning time mix">
                <div className={cn(SURFACE_PANEL, 'h-full px-5 pb-5 pt-6 sm:px-6')}>
                  <div className="mb-5 space-y-1">
                    <h2 className="text-[15px] font-semibold leading-tight text-[color:var(--t1)]">Time on learning</h2>
                    <p className="text-[12px] text-[color:var(--t2)]">
                      {memberRecord ? 'Mix tilted from learner emphasis (demo)' : 'Estimated mix across formats'}
                    </p>
                  </div>
                  <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:justify-between">
                    <div className="h-[200px] w-full max-w-[220px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={learningMixData}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={56}
                            outerRadius={80}
                            paddingAngle={2}
                            stroke="var(--s3)"
                            strokeWidth={1}
                          >
                            {learningMixData.map((entry) => (
                              <Cell key={entry.name} fill={entry.fill} />
                            ))}
                          </Pie>
                          <Tooltip
                            formatter={(v: number, name: string) => [`${v}%`, name]}
                            contentStyle={{
                              borderRadius: 10,
                              border: '1px solid var(--line2)',
                              background: 'var(--s2)',
                              fontSize: 12,
                              color: 'var(--t1)',
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <ul className="w-full max-w-xs space-y-1">
                      {learningMixData.map((s) => (
                        <li
                          key={s.name}
                          className="flex items-center justify-between rounded-[10px] px-3 py-2 text-[13px] transition-colors duration-200 hover:bg-white/[0.04]"
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.fill }} aria-hidden />
                            <span className="truncate text-[color:var(--t1)]">{s.name}</span>
                          </span>
                          <span className="shrink-0 tabular-nums text-[color:var(--t2)]">{s.value}%</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </section>

              <section aria-label="Practice sessions vs target">
                <div className={cn(SURFACE_PANEL, 'h-full px-5 pb-5 pt-6 sm:px-6')}>
                  <div className="mb-5 space-y-1">
                    <h2 className="text-[15px] font-semibold leading-tight text-[color:var(--t1)]">
                      Practice volume vs target
                    </h2>
                    <p className="text-[12px] text-[color:var(--t2)]">
                      {memberRecord
                        ? 'Sessions for selected person vs scaled goal (demo)'
                        : 'Sessions logged against weekly goal'}
                    </p>
                  </div>
                  <div className="w-full min-w-0">
                    <MultiSeriesBarBig
                      variant="workspace"
                      embedded
                      compact
                      groupedData={practiceGroupedBarData}
                      legendItems={[
                        { name: 'Sessions', color: '#60a5fa' },
                        { name: 'Target', color: 'rgba(148,163,184,0.65)' },
                      ]}
                      colorScheme={['#60a5fa', 'rgba(148,163,184,0.7)']}
                      timePeriodOptions={[]}
                    />
                  </div>
                </div>
              </section>
            </div>

            {/* 5 — Program metric explorer (shadcn-style chart + metric scannability) */}
            <section aria-label="Program trend">
              <ProgramTrendExplorer
                surfaceClassName={SURFACE_PANEL}
                memberScoped={!!memberRecord}
                series={programTrendSeries}
                metricKeys={METRIC_KEYS}
                selected={programMetric}
                onSelect={setProgramMetric}
              />
            </section>

            <div
              className={cn(
                'flex flex-wrap items-center justify-between gap-3 rounded-[12px]',
                'border border-dashed border-[color:color-mix(in_oklab,white_14%,var(--line2))]',
                'bg-[color:var(--s1)] px-5 py-4 text-[13px] text-[color:var(--t2)]',
              )}
            >
              <span className="inline-flex items-center gap-2">
                <BookOpen className="size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
                Prefer rep-level practice data? Open{' '}
                <Link
                  href="/team"
                  className="font-semibold text-[color:var(--blue)] underline-offset-4 hover:underline"
                >
                  Team practice
                </Link>
                .
              </span>
              <Link
                href="/library"
                className="inline-flex items-center gap-1.5 font-semibold text-[color:var(--t1)] underline-offset-4 hover:text-[color:var(--blue)] hover:underline"
              >
                <Users className="size-4 text-[color:var(--t2)]" aria-hidden />
                Content library
              </Link>
            </div>

            <DashboardAppFooter />
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
