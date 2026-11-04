'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  ChevronDown,
  Info,
  Search,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import type { EnhancedDashboardData, HatchRepProgressRow } from '@/features/hatch-admin/api';
import type {
  CommandCenterResponse,
  TeamAnalyticsLite,
} from '@/features/hatch-admin/types/commandCenterTypes';
import type { LucideIcon } from 'lucide-react';
import { REP_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  REP_CARD_SURFACE,
} from '@/features/home/RepOverviewCardShell';
import { AdminManageTargetsDrawer } from '@/components/workspace/AdminManageTargetsDrawer';
import { fetchTeamMonthlyGoals, parseTeamMonthlyGoal } from '@/features/home/adminTeamGoalsApi';
import { authFetch } from '@/lib/api/authFetch';
import type { WorkBoardItem, WorkBoardSummary } from '@/features/work-board/api';
import { DEFAULT_WEEKLY_PRACTICE_GOAL } from '@/features/home/RepOverviewKpiRow';
import { useAdminTeams, type AdminTeam } from '@/hooks/useAdminTeams';
import { greetingWithName } from '@/lib/timeGreeting';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

const DROPDOWN_CONTENT =
  'min-w-[12.5rem] border-0 bg-[#1e293b] p-1.5 text-white shadow-xl dark:bg-[#0f172a]';
const DROPDOWN_ITEM =
  'cursor-pointer rounded-lg px-2.5 py-2 text-sn-sm font-medium text-white/90 focus:bg-[color:var(--blue)] focus:text-white data-[highlighted]:bg-[color:var(--blue)] data-[highlighted]:text-white';
const DROPDOWN_TRIGGER =
  'inline-flex items-center gap-1.5 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-sn-sm font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35';

const ATTENTION_SHOWN = 3;

const ADMIN_CARD_PAD = 'p-4 sm:p-5';
const ADMIN_TABLE_HEAD =
  'bg-[color:var(--s3)] text-[11px] font-semibold uppercase tracking-[0.04em] text-[color:var(--t3)]';

const PILL_WARN =
  'inline-flex rounded-full bg-[color:var(--at)] px-2.5 py-0.5 text-[12px] font-medium text-[color:var(--a)]';
const PILL_OK =
  'inline-flex rounded-full bg-[color:var(--gt)] px-2.5 py-0.5 text-[12px] font-medium text-[color:var(--g)]';
const PILL_DELTA_UP =
  'inline-flex items-center gap-0.5 rounded-full bg-[color:var(--gt)] px-2 py-0.5 text-[12px] font-semibold tabular-nums text-[color:var(--g)] ring-1 ring-inset ring-[color:var(--gb)]';
const PILL_DELTA_DOWN =
  'inline-flex items-center gap-0.5 rounded-full bg-[color:var(--rt)] px-2 py-0.5 text-[12px] font-semibold tabular-nums text-[color:var(--r)]';
const OUTLINE_BTN =
  'inline-flex items-center justify-center rounded-xl border border-[color:var(--blue)] px-3.5 py-2 text-sn-sm font-bold text-[color:var(--blue)] transition-colors hover:bg-[color:color-mix(in_oklab,var(--blue)_8%,transparent)]';

function money(n: number): string {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(n);
}

function monthLabel(year: number, month: number): string {
  return new Date(year, month - 1, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
}

function monthShort(year: number, month: number): string {
  return new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: 'long' });
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
}

function avgScores(reps: CommandCenterResponse['skill_radar_reps']) {
  const totals = new Map<string, { sum: number; n: number }>();
  for (const rep of reps) {
    for (const [dim, score] of Object.entries(rep.dimensions ?? {})) {
      if (typeof score !== 'number' || !Number.isFinite(score)) continue;
      const cur = totals.get(dim) ?? { sum: 0, n: 0 };
      cur.sum += score;
      cur.n += 1;
      totals.set(dim, cur);
    }
  }
  return [...totals.entries()]
    .map(([name, { sum, n }]) => ({ name, score: Math.round(sum / Math.max(1, n)) }))
    .sort((a, b) => b.score - a.score);
}

function relativeDay(iso: string | null): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  const days = Math.floor((Date.now() - ms) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function latestUpdatedLabel(isos: (string | null | undefined)[]): string {
  const times = isos
    .map((iso) => (iso ? Date.parse(iso) : NaN))
    .filter((n) => Number.isFinite(n)) as number[];
  if (!times.length) return 'No sales updates yet';
  const latest = Math.max(...times);
  const days = Math.floor((Date.now() - latest) / 86_400_000);
  if (days <= 0) return 'Updated today';
  if (days === 1) return 'Updated yesterday';
  return `Updated ${new Date(latest).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
}

type AttentionReason = { label: string; kind: 'overdue' | 'goal' | 'idle' };

const KPI_VALUE =
  'text-[30px] font-bold leading-none tabular-nums tracking-[-0.02em] text-[color:var(--t1)]';

function KpiContextLine({ line, tooltip }: { line: string; tooltip: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <p className="mt-1 truncate whitespace-nowrap text-[13px] leading-snug text-[color:var(--t2)]">
          {line}
        </p>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="max-w-[16rem] px-2.5 py-1.5 text-xs leading-snug">
        {tooltip}
      </TooltipContent>
    </Tooltip>
  );
}

function AdminKpiTile({
  icon: Icon,
  iconShellClassName,
  label,
  labelTooltip,
  value,
  valueSuffix,
  contextLine,
  contextTooltip,
  footer,
  reserveFooterSpace = true,
}: {
  icon: LucideIcon;
  iconShellClassName: string;
  label: string;
  labelTooltip?: string;
  value: ReactNode;
  valueSuffix?: ReactNode;
  contextLine: string;
  contextTooltip: string;
  footer?: ReactNode;
  reserveFooterSpace?: boolean;
}) {
  const labelNode = labelTooltip ? (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="max-w-full truncate text-left text-[13px] font-semibold leading-snug text-[color:var(--t1)] underline decoration-transparent underline-offset-2 hover:decoration-[color:var(--line2)]"
        >
          {label}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[18rem] px-2.5 py-1.5 text-xs leading-snug">
        {labelTooltip}
      </TooltipContent>
    </Tooltip>
  ) : (
    <p className="truncate text-[13px] font-semibold leading-snug text-[color:var(--t1)]">{label}</p>
  );

  return (
    <div className={cn(REP_CARD_SURFACE, 'flex h-full min-h-[8.75rem] flex-col p-4')}>
      <div className="flex min-w-0 items-center gap-2">
        <span
          className={cn(
            'flex size-7 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset',
            iconShellClassName,
          )}
        >
          <Icon className="size-3.5" strokeWidth={2.25} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">{labelNode}</div>
      </div>
      <div className="mt-2 flex min-h-[2.25rem] flex-wrap items-baseline gap-2">
        {value}
        {valueSuffix}
      </div>
      <KpiContextLine line={contextLine} tooltip={contextTooltip} />
      {reserveFooterSpace ? (
        <div className="mt-auto pt-2.5">{footer ?? <div className="h-1.5 w-full" aria-hidden />}</div>
      ) : null}
    </div>
  );
}

function ThinBlueProgressBar({ value }: { value: number }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div
      className="h-1.5 w-full overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s4))]"
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-700" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function AdminTeamOverview({
  dashboard,
  displayFirstName = 'there',
  cc,
  teamAnalytics: _teamAnalytics,
  enrolledProgressReps,
  dateRange: _dateRange,
}: {
  dashboard: EnhancedDashboardData;
  displayFirstName?: string;
  cc: CommandCenterResponse;
  teamAnalytics: TeamAnalyticsLite;
  enrolledProgressReps?: readonly HatchRepProgressRow[];
  dateRange: AnalyticsDateRange;
}) {
  const reduceMotion = useReducedMotion();
  const userId = useAuthStore((s) => s.user?.id);
  const now = useMemo(() => new Date(), []);
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [repQuery, setRepQuery] = useState('');
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [selectedTeam, setSelectedTeam] = useState<AdminTeam>({
    id: 'all',
    name: 'All teams',
    color: '#4f8ef7',
    repCount: 0,
  });
  const { teams, loading: teamsLoading } = useAdminTeams();
  const greeting = useMemo(() => greetingWithName(displayFirstName), [displayFirstName]);

  useEffect(() => {
    if (!teams.length) return;
    if (selectedTeam.id === 'all') return;
    if (!teams.some((t) => t.id === selectedTeam.id)) {
      setSelectedTeam(teams.find((t) => t.id === 'all') ?? teams[0]!);
    }
  }, [teams, selectedTeam.id]);

  const goalsQuery = useQuery({
    queryKey: ['admin-team-goals', userId, year, month],
    queryFn: async () => {
      const res = await fetchTeamMonthlyGoals(year, month);
      if (res.error || !res.data) throw new Error(res.error || 'Failed to load team goals');
      return parseTeamMonthlyGoal(res.data);
    },
    enabled: Boolean(userId),
    staleTime: 30_000,
  });

  const boardSummaryQuery = useQuery({
    queryKey: ['work-board-summary', userId],
    queryFn: async () => {
      const res = await authFetch<WorkBoardSummary>('/api/work-board/summary');
      if (res.error || !res.data) return null;
      return res.data;
    },
    enabled: Boolean(userId),
    staleTime: 60_000,
  });

  const boardItemsQuery = useQuery({
    queryKey: ['work-board-items-admin', userId],
    queryFn: async () => {
      const res = await authFetch<{ items: WorkBoardItem[] }>('/api/work-board/items');
      if (res.error) throw new Error(res.error);
      return res.data?.items ?? [];
    },
    enabled: Boolean(userId),
    staleTime: 60_000,
  });

  const teamMemberIds = useMemo(() => {
    if (selectedTeam.id === 'all') return null as Set<string> | null;
    const ids = new Set<string>();
    for (const r of cc.skill_radar_reps ?? []) {
      if (r.team_id === selectedTeam.id && r.user_id) ids.add(r.user_id);
    }
    for (const r of enrolledProgressReps ?? []) {
      if (r.course_id === selectedTeam.id && r.user_id) ids.add(r.user_id);
    }
    return ids;
  }, [selectedTeam.id, cc.skill_radar_reps, enrolledProgressReps]);

  const reps = useMemo(() => {
    const all = cc.rep_details ?? [];
    if (!teamMemberIds) return all;
    return all.filter((r) => r.user_id && teamMemberIds.has(r.user_id));
  }, [cc.rep_details, teamMemberIds]);

  const eligible = Math.max(
    reps.length,
    teamMemberIds
      ? teamMemberIds.size
      : Math.max(enrolledProgressReps?.length ?? 0, dashboard.team_stats?.total_enrolled ?? 0),
  );

  const practiced = useMemo(() => {
    const goal = DEFAULT_WEEKLY_PRACTICE_GOAL;
    const meeting = reps.filter((r) => (r.sessionsCount ?? 0) >= goal).length;
    return { meeting, eligible: Math.max(eligible, reps.length), goal };
  }, [reps, eligible]);

  const practiceScores = useMemo(() => {
    const scores = reps
      .map((r) => {
        const hist = r.session_history ?? [];
        if (!hist.length) return null;
        const recent = hist.slice(-5).map((h) => h.score).filter((n) => Number.isFinite(n));
        if (!recent.length) return null;
        return recent.reduce((a, b) => a + b, 0) / recent.length;
      })
      .filter((n): n is number => n != null);
    if (!scores.length) {
      const fromProgress = (enrolledProgressReps ?? [])
        .map((r) => r.avg_score)
        .filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
      if (!fromProgress.length) return { avg: null as number | null, delta: null as number | null };
      return {
        avg: Math.round(fromProgress.reduce((a, b) => a + b, 0) / fromProgress.length),
        delta: null,
      };
    }
    const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
    const prior: number[] = [];
    const recent: number[] = [];
    for (const r of reps) {
      const hist = (r.session_history ?? []).map((h) => h.score).filter((n) => Number.isFinite(n));
      if (hist.length >= 4) {
        const mid = Math.floor(hist.length / 2);
        prior.push(hist.slice(0, mid).reduce((a, b) => a + b, 0) / mid);
        recent.push(hist.slice(mid).reduce((a, b) => a + b, 0) / (hist.length - mid));
      }
    }
    const delta =
      prior.length && recent.length
        ? Math.round(
            recent.reduce((a, b) => a + b, 0) / recent.length -
              prior.reduce((a, b) => a + b, 0) / prior.length,
          )
        : null;
    return { avg, delta };
  }, [reps, enrolledProgressReps]);

  const assignments = useMemo(() => {
    const items = boardItemsQuery.data ?? [];
    const withDue = items.filter((i) => i.due_date && i.status !== 'done');
    const overdue =
      boardSummaryQuery.data?.overdue ??
      items.filter((i) => {
        if (!i.due_date || i.status === 'done') return false;
        return Date.parse(i.due_date) < Date.now();
      }).length;
    const dueSoon = withDue.length;
    const onTime = Math.max(0, dueSoon - overdue);
    const pct = dueSoon > 0 ? Math.round((onTime / dueSoon) * 100) : null;
    return { onTime, dueSoon, overdue, pct };
  }, [boardItemsQuery.data, boardSummaryQuery.data]);

  const attention = useMemo(() => {
    const overdueByUser = new Map<string, number>();
    for (const item of boardItemsQuery.data ?? []) {
      if (item.status === 'done' || !item.due_date) continue;
      if (Date.parse(item.due_date) >= Date.now()) continue;
      for (const a of item.assignees ?? []) {
        overdueByUser.set(a.id, (overdueByUser.get(a.id) ?? 0) + 1);
      }
    }

    const rows: { id: string; name: string; initials: string; reasons: AttentionReason[] }[] = [];
    for (const r of reps) {
      const id = r.user_id ?? r.name;
      const reasons: AttentionReason[] = [];
      const overdue = r.user_id ? overdueByUser.get(r.user_id) ?? 0 : 0;
      if (overdue > 0) {
        reasons.push({
          label: `${overdue} assignment${overdue === 1 ? '' : 's'} overdue`,
          kind: 'overdue',
        });
      }
      if ((r.sessionsCount ?? 0) > 0 && (r.sessionsCount ?? 0) < DEFAULT_WEEKLY_PRACTICE_GOAL) {
        reasons.push({ label: 'Below practice goal', kind: 'goal' });
      }
      if ((r.sessionsCount ?? 0) === 0) {
        reasons.push({ label: 'No practice this week', kind: 'idle' });
      }
      const weak = Object.entries(r.dimensions ?? {}).sort((a, b) => a[1] - b[1])[0];
      if (weak && weak[1] < 55 && reasons.length === 0) {
        reasons.push({ label: `Low ${weak[0].toLowerCase()}`, kind: 'goal' });
      }
      if (reasons.length) {
        rows.push({
          id: String(id),
          name: r.name,
          initials: r.initials || initials(r.name),
          reasons,
        });
      }
    }
    rows.sort((a, b) => b.reasons.length - a.reasons.length);
    return rows;
  }, [reps, boardItemsQuery.data]);

  /** Highest → lowest for display; lowest bar uses amber. */
  const skills = useMemo(() => {
    const radar = (cc.skill_radar_reps ?? []).filter((r) =>
      teamMemberIds ? Boolean(r.user_id && teamMemberIds.has(r.user_id)) : true,
    );
    if (teamMemberIds) {
      return avgScores(radar).slice(0, 3);
    }
    const fromFocus = (cc.team_focus_area?.weakest ?? []).map((w) => ({
      name: w.name,
      score: Math.round(w.pct),
    }));
    const base = fromFocus.length ? fromFocus.slice(0, 3) : avgScores(radar).slice(0, 3);
    return [...base].sort((a, b) => b.score - a.score);
  }, [cc.team_focus_area, cc.skill_radar_reps, teamMemberIds]);

  const goals = useMemo(() => {
    const data = goalsQuery.data;
    if (!data) return undefined;
    if (!teamMemberIds) return data;
    const rows = data.rows.filter((r) => teamMemberIds.has(r.userId));
    const salesTotal = rows.reduce((s, r) => s + r.sales, 0);
    const targetTotal = rows.reduce((s, r) => s + r.target, 0);
    return {
      ...data,
      rows,
      salesTotal,
      targetTotal,
      repsReported: rows.filter((r) => r.exists).length,
      repsTotal: rows.length,
    };
  }, [goalsQuery.data, teamMemberIds]);

  const salesPct =
    goals && goals.targetTotal > 0
      ? Math.min(100, Math.round((goals.salesTotal / goals.targetTotal) * 100))
      : 0;
  const remaining = Math.max(0, (goals?.targetTotal ?? 0) - (goals?.salesTotal ?? 0));
  const reportedUpdated = latestUpdatedLabel((goals?.rows ?? []).map((r) => r.updatedAt));

  const tableRows = useMemo(() => {
    const goalByUser = new Map((goals?.rows ?? []).map((r) => [r.userId, r]));
    const progressByUser = new Map((enrolledProgressReps ?? []).map((r) => [r.user_id, r]));
    const overdueByUser = new Map<string, number>();
    for (const item of boardItemsQuery.data ?? []) {
      if (item.status === 'done' || !item.due_date) continue;
      if (Date.parse(item.due_date) >= Date.now()) continue;
      for (const a of item.assignees ?? []) {
        overdueByUser.set(a.id, (overdueByUser.get(a.id) ?? 0) + 1);
      }
    }

    const enrolledForTeam = (enrolledProgressReps ?? []).filter((r) =>
      teamMemberIds ? teamMemberIds.has(r.user_id) : true,
    );
    const base =
      reps.length > 0
        ? reps
        : enrolledForTeam.map((r) => ({
            user_id: r.user_id,
            name: r.full_name?.trim() || r.email || 'Rep',
            initials: initials(r.full_name || r.email || 'R'),
            sessionsCount: 0,
            session_history: [] as { label: string; score: number }[],
            dimensions: {} as Record<string, number>,
          }));

    return base
      .map((r) => {
        const id = r.user_id ?? '';
        const goal = id ? goalByUser.get(id) : undefined;
        const progress = id ? progressByUser.get(id) : undefined;
        const hist = r.session_history ?? [];
        const recent = hist.slice(-5).map((h) => h.score).filter((n) => Number.isFinite(n));
        const score =
          recent.length > 0
            ? Math.round(recent.reduce((a, b) => a + b, 0) / recent.length)
            : typeof progress?.avg_score === 'number'
              ? Math.round(progress.avg_score)
              : null;
        const prior = hist.slice(-10, -5).map((h) => h.score).filter((n) => Number.isFinite(n));
        const delta =
          recent.length && prior.length
            ? Math.round(
                recent.reduce((a, b) => a + b, 0) / recent.length -
                  prior.reduce((a, b) => a + b, 0) / prior.length,
              )
            : null;
        const sales = goal?.sales ?? 0;
        const target = goal?.target ?? 0;
        const attain = target > 0 ? Math.min(100, Math.round((sales / target) * 100)) : null;
        const overdue = id ? overdueByUser.get(id) ?? 0 : 0;
        let training = 'On track';
        let trainingTone: 'ok' | 'warn' = 'ok';
        if (overdue > 0) {
          training = `${overdue} overdue`;
          trainingTone = 'warn';
        } else if (
          (r.sessionsCount ?? 0) > 0 &&
          (r.sessionsCount ?? 0) < DEFAULT_WEEKLY_PRACTICE_GOAL
        ) {
          training = 'Below practice goal';
          trainingTone = 'warn';
        } else if ((r.sessionsCount ?? 0) === 0 && reps.length > 0) {
          training = 'No practice this week';
          trainingTone = 'warn';
        }
        return {
          id: id || r.name,
          name: r.name,
          initials: r.initials || initials(r.name),
          sales,
          target,
          attain,
          score,
          delta,
          training,
          trainingTone,
          updatedAt: goal?.updatedAt ?? null,
          reported: Boolean(goal?.exists),
        };
      })
      .filter((r) => {
        const q = repQuery.trim().toLowerCase();
        if (!q) return true;
        return r.name.toLowerCase().includes(q);
      });
  }, [reps, goals, enrolledProgressReps, boardItemsQuery.data, repQuery, teamMemberIds]);

  const monthOptions = useMemo(() => {
    const opts: { year: number; month: number; label: string }[] = [];
    for (let i = 0; i < 6; i += 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      opts.push({
        year: d.getFullYear(),
        month: d.getMonth() + 1,
        label: monthLabel(d.getFullYear(), d.getMonth() + 1),
      });
    }
    return opts;
  }, [now]);

  const attentionPreview = attention.slice(0, ATTENTION_SHOWN);
  const lowestSkill = skills.length ? skills[skills.length - 1]! : null;

  const teamOptions = useMemo(() => {
    const hasAll = teams.some((t) => t.id === 'all');
    return hasAll
      ? teams
      : [{ id: 'all', name: 'All teams', color: '#4f8ef7', repCount: 0 }, ...teams];
  }, [teams]);

  const practiceGoalPct =
    practiced.eligible > 0
      ? Math.round((practiced.meeting / Math.max(practiced.eligible, 1)) * 100)
      : 0;

  return (
    <div className="flex min-w-0 flex-col gap-4 pb-6">
      <header className="flex flex-wrap items-start justify-between gap-4 pt-6">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[color:var(--blue)]">
            Admin
          </p>
          <h1 className="mt-1 text-[30px] font-bold leading-[1.15] tracking-[-0.02em] text-[color:var(--t1)]">
            {greeting}
          </h1>
          <p className="mt-1 text-[15px] leading-normal text-[color:var(--t2)]">
            See who needs support and where to focus training.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className={DROPDOWN_TRIGGER} disabled={teamsLoading}>
                <Users className="size-3.5 text-[color:var(--t3)]" aria-hidden />
                <span className="max-w-[9rem] truncate">{selectedTeam.name}</span>
                <ChevronDown className="size-3.5 text-[color:var(--t3)]" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className={DROPDOWN_CONTENT}>
              {teamOptions.map((team) => {
                const active = team.id === selectedTeam.id;
                return (
                  <DropdownMenuItem
                    key={team.id}
                    className={cn(DROPDOWN_ITEM, active && 'bg-[color:var(--blue)] text-white')}
                    onSelect={() => setSelectedTeam(team)}
                  >
                    <Check
                      className={cn('size-3.5 shrink-0', active ? 'opacity-100' : 'opacity-0')}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1 truncate">{team.name}</span>
                    {team.repCount > 0 ? (
                      <span className="text-[11px] text-white/60">{team.repCount}</span>
                    ) : null}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className={DROPDOWN_TRIGGER}>
                <CalendarDays className="size-3.5 text-[color:var(--t3)]" aria-hidden />
                <span>{monthLabel(year, month)}</span>
                <ChevronDown className="size-3.5 text-[color:var(--t3)]" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className={DROPDOWN_CONTENT}>
              {monthOptions.map((opt) => {
                const active = opt.year === year && opt.month === month;
                return (
                  <DropdownMenuItem
                    key={`${opt.year}-${opt.month}`}
                    className={cn(DROPDOWN_ITEM, active && 'bg-[color:var(--blue)] text-white')}
                    onSelect={() => {
                      setYear(opt.year);
                      setMonth(opt.month);
                    }}
                  >
                    <Check
                      className={cn('size-3.5 shrink-0', active ? 'opacity-100' : 'opacity-0')}
                      aria-hidden
                    />
                    {opt.label}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>

          <Link
            href="/library?tab=courses"
            className="inline-flex items-center justify-center rounded-xl bg-[color:var(--blue)] px-3.5 py-2 text-sn-sm font-bold text-white transition-colors hover:bg-[color:var(--blue-h)]"
          >
            Assign training
          </Link>
        </div>
      </header>

      <section aria-label="Training this week">
        <TooltipProvider delayDuration={200}>
          <div className="grid min-w-0 grid-cols-1 items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <AdminKpiTile
              icon={Target}
              iconShellClassName={REP_KPI_ICON_SHELL.sky}
              label="Meeting practice goals"
              labelTooltip={`Share of eligible reps who met the weekly practice goal (${DEFAULT_WEEKLY_PRACTICE_GOAL}+ scored sessions this week).`}
              value={
                <span className={KPI_VALUE}>
                  {practiced.eligible > 0
                    ? `${practiced.meeting} of ${practiced.eligible}`
                    : '—'}
                </span>
              }
              contextLine={
                practiced.eligible > 0
                  ? `${practiceGoalPct}% of eligible reps`
                  : 'No eligible reps yet'
              }
              contextTooltip={
                practiced.eligible > 0
                  ? `${practiceGoalPct}% of eligible reps met the weekly practice goal (${DEFAULT_WEEKLY_PRACTICE_GOAL}+ sessions).`
                  : 'No eligible reps in the selected team for this week yet.'
              }
              footer={
                <ThinBlueProgressBar value={practiced.eligible > 0 ? practiceGoalPct : 0} />
              }
            />
            <AdminKpiTile
              icon={TrendingUp}
              iconShellClassName={REP_KPI_ICON_SHELL.emerald}
              label="Team practice score"
              value={
                <span className={KPI_VALUE}>
                  {practiceScores.avg != null ? `${practiceScores.avg}/100` : '—'}
                </span>
              }
              valueSuffix={
                practiceScores.avg != null &&
                practiceScores.delta != null &&
                practiceScores.delta > 0 ? (
                  <span className={PILL_DELTA_UP}>↑ {practiceScores.delta} points</span>
                ) : null
              }
              contextLine={
                practiceScores.avg != null ? 'Vs prior week' : 'No scored practice yet'
              }
              contextTooltip={
                practiceScores.avg != null
                  ? 'Average of recent scored practice vs the prior half of each rep’s history in the selected team.'
                  : 'No scored practice yet for this team and period.'
              }
            />
            <AdminKpiTile
              icon={CalendarDays}
              iconShellClassName={REP_KPI_ICON_SHELL.blue}
              label="Assignments on time"
              value={
                <span className={KPI_VALUE}>
                  {assignments.pct != null ? `${assignments.pct}%` : '—'}
                </span>
              }
              contextLine={
                assignments.dueSoon > 0
                  ? `${assignments.onTime} of ${assignments.dueSoon} due this week`
                  : 'None due this week'
              }
              contextTooltip={
                assignments.dueSoon > 0
                  ? `${assignments.onTime} of ${assignments.dueSoon} assignments with due dates are still on time this week.`
                  : 'No assignments with due dates this week.'
              }
            />
            <AdminKpiTile
              icon={AlertTriangle}
              iconShellClassName={REP_KPI_ICON_SHELL.amber}
              label="Training needs attention"
              value={
                <span
                  className={cn(
                    'inline-flex items-center rounded-full px-3 py-1 text-[22px] font-bold tabular-nums leading-none',
                    attention.length > 0
                      ? 'bg-[color:var(--at)] text-[color:var(--a)] ring-1 ring-inset ring-[color:var(--ab)]'
                      : 'bg-[color:var(--s4)] text-[color:var(--t3)] ring-1 ring-inset ring-[color:var(--line2)]',
                  )}
                >
                  {attention.length} reps
                </span>
              }
              contextLine={
                attention.length > 0 ? 'Overdue or missed goals' : 'All reps on track'
              }
              contextTooltip={
                attention.length > 0
                  ? 'Reps with overdue assignments or missed weekly practice goals in the selected team.'
                  : 'No reps need attention right now.'
              }
            />
          </div>
        </TooltipProvider>
      </section>

      <motion.section
        aria-label="Team revenue"
        className={cn(REP_CARD_SURFACE, 'overflow-hidden')}
        initial={reduceMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={
          reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 28 }
        }
      >
        <div
          className={cn(
            'flex flex-wrap items-start justify-between gap-3 border-b border-[color:var(--line2)]',
            ADMIN_CARD_PAD,
            'pb-3',
          )}
        >
          <h2 className="text-[20px] font-bold text-[color:var(--t1)]">
            Team revenue · {monthShort(year, month)}
          </h2>
          <button type="button" onClick={() => setTargetsOpen(true)} className={OUTLINE_BTN}>
            Manage targets
          </button>
        </div>
        <div
          className={cn(
            'grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(10rem,auto)] lg:items-center',
            ADMIN_CARD_PAD,
            'pt-4',
          )}
        >
          <div>
            {goalsQuery.isPending ? (
              <div className="space-y-3" aria-busy>
                <div className="h-9 w-2/3 sn-sk rounded-md" />
                <div className="h-4 w-full sn-sk rounded-full" />
              </div>
            ) : goalsQuery.isError ? (
              <p className="text-[14px] text-[color:var(--t2)]">Could not load team revenue.</p>
            ) : (
              <>
                <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0">
                  <span className="text-[44px] font-bold tabular-nums leading-none tracking-[-0.02em] text-[color:var(--t1)]">
                    {money(goals?.salesTotal ?? 0)}
                  </span>
                  <span className="text-[18px] font-normal tabular-nums text-[color:var(--t2)]">
                    of {money(goals?.targetTotal ?? 0)} target
                  </span>
                </p>
                <div className="mt-3">
                  <div
                    className="h-4 w-full overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s4))]"
                    role="progressbar"
                    aria-valuenow={salesPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-700"
                      style={{ width: `${salesPct}%` }}
                    />
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-[14px] text-[color:var(--t2)]">
                  <span className="font-bold tabular-nums text-[color:var(--t1)]">
                    {salesPct}% achieved
                  </span>
                  <span className="h-4 w-px shrink-0 bg-[color:var(--line2)]" aria-hidden />
                  <span>
                    <span className="font-bold tabular-nums text-[color:var(--t1)]">
                      {money(remaining)}
                    </span>{' '}
                    remaining
                  </span>
                </div>
              </>
            )}
          </div>
          <div className="flex flex-col justify-center border-t border-[color:var(--line2)] pt-4 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
            <p className="text-[22px] font-bold tabular-nums text-[color:var(--t1)]">
              {goals?.repsReported ?? 0} of {goals?.repsTotal ?? 0} reps reported
            </p>
            <p className="mt-1 text-[14px] leading-snug text-[color:var(--t2)]">
              Rep reported · {reportedUpdated}
            </p>
          </div>
        </div>
        <div className="border-t border-[color:var(--line2)] px-4 py-3 sm:px-5">
          <p className="flex items-start gap-1.5 text-[13px] leading-snug text-[color:var(--t3)]">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Team target is the sum of assigned rep targets. Revenue is monthly independently of
            weekly training metrics.
          </p>
        </div>
      </motion.section>

      <div className="grid min-w-0 grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
        <section className={cn(REP_CARD_SURFACE, 'flex flex-col overflow-hidden')}>
          <div className={cn(ADMIN_CARD_PAD, 'pb-2')}>
            <h3 className="text-[20px] font-bold text-[color:var(--t1)]">Reps needing attention</h3>
            {attention.length > 0 ? (
              <p className="mt-0.5 text-[13px] text-[color:var(--t2)]">
                {attention.length} rep{attention.length === 1 ? '' : 's'} ·{' '}
                {Math.min(ATTENTION_SHOWN, attention.length)} shown
              </p>
            ) : null}
          </div>
          {attention.length === 0 ? (
            <div className="flex flex-1 items-center justify-center px-4 py-6 text-center">
              <p className="text-[14px] text-[color:var(--t2)]">No attention items right now.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[22rem] border-collapse text-left">
                <thead>
                  <tr className={ADMIN_TABLE_HEAD}>
                    <th className="px-4 py-2 font-semibold sm:px-5">Rep</th>
                    <th className="px-2 py-2 font-semibold">Reason</th>
                    <th className="px-4 py-2 text-right font-semibold sm:px-5">Next action</th>
                  </tr>
                </thead>
                <tbody>
                  {attentionPreview.map((row) => (
                    <tr key={row.id} className="border-b border-[color:var(--line2)] last:border-0">
                      <td className="h-12 px-4 py-0 pr-2 sm:px-5">
                        <div className="flex h-12 items-center gap-2.5">
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-[11px] font-bold text-[color:var(--t1)]">
                            {row.initials}
                          </span>
                          <span className="truncate text-[14px] font-bold text-[color:var(--t1)]">
                            {row.name}
                          </span>
                        </div>
                      </td>
                      <td className="h-12 px-2 py-0">
                        <div className="flex h-12 items-center">
                          {row.reasons.slice(0, 1).map((reason) => (
                            <span key={reason.label} className={PILL_WARN}>
                              {reason.label}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="h-12 px-4 py-0 text-right sm:px-5">
                        <div className="flex h-12 items-center justify-end">
                          <Link
                            href={row.id ? `/team?rep=${encodeURIComponent(row.id)}` : '/team'}
                            className="inline-flex items-center gap-0.5 text-[14px] font-medium text-[color:var(--blue)] hover:text-[color:var(--blue-h)]"
                          >
                            View rep
                            <span aria-hidden>→</span>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className={cn('mt-auto border-t border-[color:var(--line2)]', ADMIN_CARD_PAD, 'py-3')}>
            <Link
              href="/team"
              className="inline-flex items-center gap-1 text-[14px] font-medium text-[color:var(--blue)] hover:text-[color:var(--blue-h)]"
            >
              {attention.length > ATTENTION_SHOWN
                ? `View all ${attention.length} reps`
                : 'View full team'}
              <span aria-hidden>→</span>
            </Link>
          </div>
        </section>

        <section className={cn(REP_CARD_SURFACE, 'flex flex-col')}>
          <div className={cn(ADMIN_CARD_PAD, 'pb-3')}>
            <h3 className="text-[20px] font-bold text-[color:var(--t1)]">Team skill focus</h3>
            <p className="mt-0.5 text-[13px] text-[color:var(--t2)]">
              Average scores from recent scored practice
            </p>
          </div>
          <div className={cn('flex flex-1 flex-col gap-3', ADMIN_CARD_PAD, 'pt-0')}>
            {skills.length === 0 ? (
              <p className="text-[14px] text-[color:var(--t2)]">
                Not enough scored practice to rank skills yet.
              </p>
            ) : (
              skills.map((skill) => {
                const isLowest = lowestSkill?.name === skill.name;
                return (
                  <div key={skill.name} className="flex items-center gap-3">
                    <p className="w-28 shrink-0 truncate text-[14px] font-medium text-[color:var(--t1)]">
                      {skill.name}
                    </p>
                    <div className="min-w-0 flex-1">
                      <div className="h-2 overflow-hidden rounded-full bg-[color:var(--s4)]">
                        <div
                          className={cn(
                            'h-full rounded-full transition-[width] duration-700',
                            isLowest ? 'bg-[color:var(--a)]' : 'bg-[color:var(--blue)]',
                          )}
                          style={{ width: `${Math.max(0, Math.min(100, skill.score))}%` }}
                        />
                      </div>
                    </div>
                    <span className="w-9 shrink-0 text-right text-[14px] font-bold tabular-nums text-[color:var(--t1)]">
                      {skill.score}
                    </span>
                  </div>
                );
              })
            )}
            {lowestSkill ? (
              <p className="flex items-start gap-1.5 text-[13px] leading-snug text-[color:var(--t2)]">
                <Info className="mt-0.5 size-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
                {lowestSkill.name} is the lowest scored skill.
              </p>
            ) : null}
            <Link
              href="/training#training-hub-practice"
              className={cn(OUTLINE_BTN, 'mt-1 w-fit self-start')}
            >
              Assign focused practice
            </Link>
          </div>
        </section>
      </div>

      <section aria-label="Sales and training by rep">
        <div className={cn(REP_CARD_SURFACE, 'overflow-hidden')}>
          <div
            className={cn(
              'flex flex-wrap items-start justify-between gap-3',
              ADMIN_CARD_PAD,
              'pb-3',
            )}
          >
            <div className="min-w-0">
              <h3 className="text-[20px] font-bold text-[color:var(--t1)]">
                Sales and training by rep
              </h3>
              <p className="mt-0.5 text-[13px] text-[color:var(--t2)]">
                Sales: {monthShort(year, month)} · Practice: this week
              </p>
            </div>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]"
                aria-hidden
              />
              <input
                value={repQuery}
                onChange={(e) => setRepQuery(e.target.value)}
                placeholder="Find a rep"
                className="h-8 w-[11rem] rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] pl-7 pr-2.5 text-[13px] text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35"
              />
            </div>
          </div>
          <div className="overflow-x-auto px-2 pb-2 sm:px-3">
            <table className="w-full min-w-[48rem] border-collapse text-left">
              <thead>
                <tr className={ADMIN_TABLE_HEAD}>
                  <th className="px-3 py-2 font-semibold sm:px-4">Rep</th>
                  <th className="px-2 py-2 font-semibold">Sales vs target</th>
                  <th className="px-2 py-2 font-semibold">Attainment</th>
                  <th className="px-2 py-2 font-semibold">Practice score</th>
                  <th className="px-2 py-2 font-semibold">Training</th>
                  <th className="px-3 py-2 font-semibold sm:px-4">Sales updated</th>
                </tr>
              </thead>
              <tbody>
                {tableRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-6 text-center text-[14px] text-[color:var(--t2)]">
                      No reps to show yet.
                    </td>
                  </tr>
                ) : (
                  tableRows.map((row) => (
                    <tr
                      key={row.id}
                      className="border-b border-[color:var(--line2)] last:border-0 transition-colors hover:bg-[color:var(--s3)]/40"
                    >
                      <td className="h-[3.25rem] px-3 py-0 sm:px-4">
                        <div className="flex h-[3.25rem] items-center gap-2.5">
                          <span className="flex size-8 items-center justify-center rounded-full bg-[color:var(--s3)] text-[11px] font-bold text-[color:var(--t1)]">
                            {row.initials}
                          </span>
                          <span className="text-[14px] font-bold text-[color:var(--t1)]">{row.name}</span>
                        </div>
                      </td>
                      <td className="h-[3.25rem] px-2 py-0 text-[14px] tabular-nums text-[color:var(--t1)]">
                        <div className="flex h-[3.25rem] items-center">
                          {row.reported || row.target > 0 || row.sales > 0 ? (
                            <>
                              {money(row.sales)}{' '}
                              <span className="text-[color:var(--t3)]">/ {money(row.target)}</span>
                            </>
                          ) : (
                            <span className="text-[color:var(--t3)]">Not reported</span>
                          )}
                        </div>
                      </td>
                      <td className="h-[3.25rem] px-2 py-0">
                        <div className="flex h-[3.25rem] items-center">
                          {row.attain != null ? (
                            <div className="flex items-center gap-2">
                              <span className="text-[14px] font-bold tabular-nums text-[color:var(--t1)]">
                                {row.attain}%
                              </span>
                              <div className="h-2 w-14 shrink-0 overflow-hidden rounded-full bg-[color:var(--s4)]">
                                <div
                                  className="h-full rounded-full bg-[color:var(--blue)]"
                                  style={{ width: `${row.attain}%` }}
                                />
                              </div>
                            </div>
                          ) : (
                            <span className="text-[14px] text-[color:var(--t3)]">—</span>
                          )}
                        </div>
                      </td>
                      <td className="h-[3.25rem] px-2 py-0">
                        <div className="flex h-[3.25rem] items-center">
                          {row.score != null ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span className="text-[14px] font-bold tabular-nums text-[color:var(--t1)]">
                                {row.score}
                              </span>
                              {row.delta != null && row.delta > 0 ? (
                                <span className={PILL_DELTA_UP}>↑ {row.delta}</span>
                              ) : null}
                            </span>
                          ) : (
                            <span className="text-[14px] text-[color:var(--t3)]">—</span>
                          )}
                        </div>
                      </td>
                      <td className="h-[3.25rem] px-2 py-0">
                        <div className="flex h-[3.25rem] items-center">
                          <span className={row.trainingTone === 'ok' ? PILL_OK : PILL_WARN}>
                            {row.training}
                          </span>
                        </div>
                      </td>
                      <td className="h-[3.25rem] px-3 py-0 text-[14px] font-normal text-[color:var(--t2)] sm:px-4">
                        <div className="flex h-[3.25rem] items-center">
                          {relativeDay(row.updatedAt)}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
        <p className="mt-2 text-[12px] text-[color:var(--t3)]">Revenue is rep reported</p>
      </section>

      <AdminManageTargetsDrawer
        open={targetsOpen}
        onOpenChange={setTargetsOpen}
        year={year}
        month={month}
      />
    </div>
  );
}
