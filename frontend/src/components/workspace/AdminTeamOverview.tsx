'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarDays,
  Info,
  Plus,
  Search,
  Target,
  Users,
} from 'lucide-react';
import { fetchTeam } from '@/features/teams/api';
import type { HatchRepProgressRow } from '@/features/hatch-admin/api';
import type {
  CommandCenterResponse,
  TeamAnalyticsLite,
} from '@/features/hatch-admin/types/commandCenterTypes';
import {
  APP_FILTER_SELECT_CONTENT,
  APP_FILTER_SELECT_ITEM,
  APP_FILTER_SELECT_TRIGGER,
} from '@/components/hatch/hatchUiTokens';
import {
  REP_CARD_SURFACE,
} from '@/features/home/RepOverviewCardShell';
import { WorkspaceTopBarActions } from '@/components/layout/WorkspaceTopBar';
import { AdminManageTargetsDrawer } from '@/components/workspace/AdminManageTargetsDrawer';
import { ScrollPop } from '@/components/ui/scroll-pop';
import { AdminOverviewHuddle } from '@/components/workspace/AdminOverviewHuddle';
import {
  AdminOverviewKpis,
  attentionReason,
  useOverviewKpis,
} from '@/components/workspace/AdminOverviewKpis';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  fetchTeamMonthlyGoals,
  parseTeamMonthlyGoal,
  saveTeamMonthlyTargets,
} from '@/features/home/adminTeamGoalsApi';
import {
  GoalProgressSlider,
  moneySliderStep,
} from '@/features/home/GoalProgressSlider';
import { authFetch } from '@/lib/api/authFetch';
import type { WorkBoardItem } from '@/features/work-board/api';
import { DEFAULT_WEEKLY_PRACTICE_GOAL } from '@/features/home/RepOverviewKpiRow';
import { teamMemberUserIdSet, useAdminTeams, type AdminTeam } from '@/hooks/useAdminTeams';
import { greetingWithName } from '@/lib/timeGreeting';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';

function redistributeTargets(
  rows: { userId: string; target: number }[],
  nextTotal: number,
): { user_id: string; target_amount: number }[] {
  const n = rows.length;
  if (n === 0) return [];
  const current = rows.reduce((s, r) => s + Math.max(0, r.target), 0);
  const targetTotal = Math.max(n, Math.round(nextTotal));
  if (current <= 0) {
    const each = Math.max(1, Math.round(targetTotal / n));
    const out = rows.map((r) => ({ user_id: r.userId, target_amount: each }));
    const sum = out.reduce((s, r) => s + r.target_amount, 0);
    const drift = targetTotal - sum;
    if (out[0]) out[0].target_amount = Math.max(1, out[0].target_amount + drift);
    return out;
  }
  const raw = rows.map((r) => ({
    user_id: r.userId,
    target_amount: Math.max(1, Math.round((Math.max(0, r.target) / current) * targetTotal)),
  }));
  const sum = raw.reduce((s, r) => s + r.target_amount, 0);
  const drift = targetTotal - sum;
  if (raw[0]) raw[0].target_amount = Math.max(1, raw[0].target_amount + drift);
  return raw;
}

const ATTENTION_SHOWN = 3;

// Controls sit on the white top bar, so they need a firmer edge than on the page canvas.
const TOPBAR_CONTROL = 'border-[color:color-mix(in_oklab,var(--t1)_14%,transparent)]';

const ADMIN_CARD_PAD = 'p-4 sm:p-5';
const ADMIN_TABLE_HEAD =
  'bg-[color:var(--s3)] text-[11px] font-semibold uppercase tracking-[0.04em] text-[color:var(--t3)]';

const PILL_WARN =
  'inline-flex rounded-full bg-[color:var(--at)] px-2.5 py-0.5 text-[12px] font-medium text-[color:var(--a)]';
const PILL_OK =
  'inline-flex rounded-full bg-[color:var(--bt)] px-2.5 py-0.5 text-[12px] font-medium text-[color:var(--blue)]';
const PILL_DELTA_UP =
  'inline-flex items-center gap-0.5 rounded-full bg-[color:var(--bt)] px-2 py-0.5 text-[12px] font-semibold tabular-nums text-[color:var(--blue)] ring-1 ring-inset ring-[color:var(--bb)]';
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

export function AdminTeamOverview({
  displayFirstName = 'there',
  cc,
  teamAnalytics: _teamAnalytics,
  enrolledProgressReps,
  dateRange: _dateRange,
}: {
  displayFirstName?: string;
  cc: CommandCenterResponse;
  teamAnalytics: TeamAnalyticsLite;
  enrolledProgressReps?: readonly HatchRepProgressRow[];
  dateRange: AnalyticsDateRange;
}) {
  const userId = useAuthStore((s) => s.user?.id);
  const queryClient = useQueryClient();
  const now = useMemo(() => new Date(), []);
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [repQuery, setRepQuery] = useState('');
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [draftTargetTotal, setDraftTargetTotal] = useState<number | null>(null);
  const [targetSaveError, setTargetSaveError] = useState<string | null>(null);
  const [selectedTeam, setSelectedTeam] = useState<AdminTeam>({
    id: 'all',
    name: 'Everyone',
    color: '#4f8ef7',
    repCount: 0,
  });
  const { teams, orgTeamId, loading: teamsLoading } = useAdminTeams();
  const greeting = useMemo(() => greetingWithName(displayFirstName), [displayFirstName]);

  useEffect(() => {
    if (!teams.length) return;
    if (selectedTeam.id === orgTeamId) {
      const org = teams.find((t) => t.id === orgTeamId);
      if (org && selectedTeam.name !== org.name) setSelectedTeam(org);
      return;
    }
    if (!teams.some((t) => t.id === selectedTeam.id)) {
      setSelectedTeam(teams.find((t) => t.id === orgTeamId) ?? teams[0]!);
    }
  }, [teams, selectedTeam.id, selectedTeam.name, orgTeamId]);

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

  const customTeamMembersQuery = useQuery({
    queryKey: ['overview-team-members', selectedTeam.id],
    queryFn: async () => {
      const res = await fetchTeam(selectedTeam.id);
      if (res.error || !res.data) throw new Error(res.error || 'Failed to load team');
      const members = res.data.members ?? [];
      return { ids: teamMemberUserIdSet(members), members };
    },
    enabled: selectedTeam.id !== orgTeamId,
    staleTime: 30_000,
  });

  const teamMemberIds = useMemo(() => {
    if (selectedTeam.id === orgTeamId) return null as Set<string> | null;
    if (!customTeamMembersQuery.isFetched || customTeamMembersQuery.isError) return null;
    return customTeamMembersQuery.data?.ids ?? new Set<string>();
  }, [
    selectedTeam.id,
    orgTeamId,
    customTeamMembersQuery.data,
    customTeamMembersQuery.isFetched,
    customTeamMembersQuery.isError,
  ]);

  const kpiTeamId = selectedTeam.id === orgTeamId ? null : selectedTeam.id;
  const kpiQuery = useOverviewKpis(kpiTeamId);

  const reps = useMemo(() => {
    const all = cc.rep_details ?? [];
    if (!teamMemberIds) return all;
    return all.filter((r) => r.user_id && teamMemberIds.has(String(r.user_id).toLowerCase()));
  }, [cc.rep_details, teamMemberIds]);

  const goalRowsScoped = useMemo(() => {
    const rows = goalsQuery.data?.rows ?? [];
    if (!teamMemberIds) return rows;
    return rows.filter((r) => teamMemberIds.has(String(r.userId).toLowerCase()));
  }, [goalsQuery.data, teamMemberIds]);

  const overviewRepRows = useMemo(() => {
    type Row = {
      user_id: string;
      name: string;
      initials: string;
      sessionsCount: number;
      session_history: { label: string; score: number }[];
      dimensions: Record<string, number>;
    };
    const byId = new Map<string, Row>();
    const inScope = (uid: string) => !teamMemberIds || teamMemberIds.has(uid.toLowerCase());

    for (const r of reps) {
      if (!r.user_id || !inScope(r.user_id)) continue;
      const uid = String(r.user_id).toLowerCase();
      byId.set(uid, {
        user_id: uid,
        name: r.name,
        initials: r.initials || initials(r.name),
        sessionsCount: r.sessionsCount ?? 0,
        session_history: r.session_history ?? [],
        dimensions: r.dimensions ?? {},
      });
    }

    for (const r of enrolledProgressReps ?? []) {
      if (!r.user_id || !inScope(r.user_id)) continue;
      const uid = String(r.user_id).toLowerCase();
      if (byId.has(uid)) continue;
      const name = r.full_name?.trim() || r.email || 'Rep';
      byId.set(uid, {
        user_id: uid,
        name,
        initials: initials(name),
        sessionsCount: 0,
        session_history: [],
        dimensions: {},
      });
    }

    for (const m of customTeamMembersQuery.data?.members ?? []) {
      if (!inScope(m.user_id)) continue;
      const uid = String(m.user_id).toLowerCase();
      if (byId.has(uid)) continue;
      const name = m.full_name?.trim() || 'Rep';
      byId.set(uid, {
        user_id: uid,
        name,
        initials: initials(name),
        sessionsCount: 0,
        session_history: [],
        dimensions: {},
      });
    }

    for (const g of goalRowsScoped) {
      if (!inScope(g.userId)) continue;
      const uid = String(g.userId).toLowerCase();
      if (byId.has(uid)) continue;
      const name = g.fullName?.trim() || g.email || 'Rep';
      byId.set(uid, {
        user_id: uid,
        name,
        initials: initials(name),
        sessionsCount: 0,
        session_history: [],
        dimensions: {},
      });
    }

    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [reps, enrolledProgressReps, goalRowsScoped, teamMemberIds, customTeamMembersQuery.data?.members]);

  const attention = useMemo(() => {
    const goal = kpiQuery.data?.weekly_practice_goal ?? DEFAULT_WEEKLY_PRACTICE_GOAL;
    return (kpiQuery.data?.attention ?? []).map((r) => ({
      id: r.user_id,
      name: r.name,
      initials: initials(r.name),
      reasons: [{ label: attentionReason(r, goal) }],
    }));
  }, [kpiQuery.data]);

  const goals = useMemo(() => {
    const data = goalsQuery.data;
    if (!data) return undefined;
    if (!teamMemberIds) return data;
    const rows = data.rows.filter((r) => teamMemberIds.has(String(r.userId).toLowerCase()));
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

  const savedTargetTotal = goals?.targetTotal ?? 0;
  const salesTotal = goals?.salesTotal ?? 0;
  const displayTargetTotal = draftTargetTotal ?? savedTargetTotal;
  const salesPct =
    displayTargetTotal > 0
      ? Math.min(100, Math.round((salesTotal / displayTargetTotal) * 100))
      : 0;
  const remaining = Math.max(0, displayTargetTotal - salesTotal);
  const reportedUpdated = latestUpdatedLabel((goals?.rows ?? []).map((r) => r.updatedAt));
  const targetSliderMin = Math.max(
    moneySliderStep(Math.max(savedTargetTotal, 100_000)),
    Math.ceil(salesTotal) || moneySliderStep(100_000),
  );
  const targetSliderMax = Math.max(
    savedTargetTotal * 2,
    salesTotal * 2,
    200_000,
    targetSliderMin + moneySliderStep(200_000),
  );
  const targetSliderStep = moneySliderStep(targetSliderMax);

  useEffect(() => {
    setDraftTargetTotal(null);
    setTargetSaveError(null);
  }, [year, month, savedTargetTotal, selectedTeam.id]);

  const saveTeamTargetMutation = useMutation({
    mutationFn: async (nextTotal: number) => {
      const rows = goals?.rows ?? [];
      if (!rows.length) throw new Error('No reps to update');
      const targets = redistributeTargets(
        rows.map((r) => ({ userId: r.userId, target: r.target })),
        nextTotal,
      );
      const res = await saveTeamMonthlyTargets(year, month, targets);
      if (res.error || !res.data) throw new Error(res.error || 'Could not save targets');
      return parseTeamMonthlyGoal(res.data);
    },
    onSuccess: (data) => {
      setTargetSaveError(null);
      setDraftTargetTotal(null);
      queryClient.setQueryData(['admin-team-goals', userId, year, month], data);
      void queryClient.invalidateQueries({ queryKey: ['admin-team-goals'] });
      void queryClient.invalidateQueries({ queryKey: ['rep-monthly-goal'] });
    },
    onError: (err: Error) => {
      setTargetSaveError(err.message || 'Could not save targets');
      setDraftTargetTotal(null);
    },
  });

  const tableRows = useMemo(() => {
    const goalByUser = new Map(
      (goals?.rows ?? []).map((r) => [String(r.userId).toLowerCase(), r] as const),
    );
    const progressByUser = new Map(
      (enrolledProgressReps ?? []).map((r) => [String(r.user_id).toLowerCase(), r] as const),
    );
    const overdueByUser = new Map<string, number>();
    for (const item of boardItemsQuery.data ?? []) {
      if (item.status === 'done' || !item.due_date) continue;
      if (Date.parse(item.due_date) >= Date.now()) continue;
      for (const a of item.assignees ?? []) {
        overdueByUser.set(a.id, (overdueByUser.get(a.id) ?? 0) + 1);
      }
    }

    return overviewRepRows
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
        } else if ((r.sessionsCount ?? 0) === 0) {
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
  }, [overviewRepRows, goals, enrolledProgressReps, boardItemsQuery.data, repQuery]);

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

  const teamOptions = teams;

  const focusSubtitle = useMemo(() => {
    if (attention.length > 0) {
      return attention.length === 1
        ? '1 rep needs support this week. Start with them below.'
        : `${attention.length} reps need support this week. Start with them below.`;
    }
    return 'Start with coaching signals, then check monthly revenue.';
  }, [attention.length]);

  const hasAnyTargets = (goals?.targetTotal ?? 0) > 0;
  const hasSalesActivity = (goals?.salesTotal ?? 0) > 0 || (goals?.repsReported ?? 0) > 0;

  return (
    <div className="flex min-w-0 flex-col gap-5 pb-6">
      <WorkspaceTopBarActions>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Select
            value={selectedTeam.id}
            onValueChange={(id) => {
              const next = teamOptions.find((t) => t.id === id);
              if (next) setSelectedTeam(next);
            }}
            disabled={teamsLoading}
          >
            <SelectTrigger
              className={cn(APP_FILTER_SELECT_TRIGGER, TOPBAR_CONTROL, 'min-w-0 sm:min-w-[10.5rem]')}
              aria-label="Filter by team"
            >
              <Users className="size-3.5 shrink-0 text-[color:var(--t2)]" aria-hidden />
              <SelectValue placeholder="Everyone" />
            </SelectTrigger>
            <SelectContent align="end" className={APP_FILTER_SELECT_CONTENT}>
              {teamOptions.map((team) => (
                <SelectItem key={team.id} value={team.id} className={APP_FILTER_SELECT_ITEM}>
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="min-w-0 truncate">{team.name}</span>
                    {team.id === orgTeamId ? (
                      <span className="shrink-0 text-sn-xs text-[color:var(--t3)]">All reps</span>
                    ) : team.repCount > 0 ? (
                      <span className="shrink-0 text-sn-xs tabular-nums text-[color:var(--t3)]">
                        {team.repCount}
                      </span>
                    ) : null}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Link
            href="/team?tab=teams&create=1"
            aria-label="Create a new team"
            title="Create team"
            className={cn(TOPBAR_CONTROL, 'inline-flex size-9 shrink-0 items-center justify-center rounded-lg border bg-[color:var(--s1)] text-[color:var(--blue)] transition-colors hover:bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s1))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35')}
          >
            <Plus className="size-4" strokeWidth={2.25} aria-hidden />
          </Link>
        </div>

        <Select
          value={`${year}-${month}`}
          onValueChange={(v) => {
            const [yRaw, mRaw] = v.split('-');
            const nextYear = Number(yRaw);
            const nextMonth = Number(mRaw);
            if (!Number.isFinite(nextYear) || !Number.isFinite(nextMonth)) return;
            setYear(nextYear);
            setMonth(nextMonth);
          }}
        >
          <SelectTrigger
            className={cn(APP_FILTER_SELECT_TRIGGER, TOPBAR_CONTROL, 'min-w-0 sm:min-w-[10.5rem]')}
            aria-label="Select month"
          >
            <CalendarDays className="size-3.5 shrink-0 text-[color:var(--t2)]" aria-hidden />
            <SelectValue placeholder="Month" />
          </SelectTrigger>
          <SelectContent align="end" className={APP_FILTER_SELECT_CONTENT}>
            {monthOptions.map((opt) => (
              <SelectItem
                key={`${opt.year}-${opt.month}`}
                value={`${opt.year}-${opt.month}`}
                className={APP_FILTER_SELECT_ITEM}
              >
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Link
          href="/library?tab=courses"
          className="inline-flex h-9 items-center justify-center rounded-lg bg-[color:var(--blue)] px-3.5 text-sn-sm font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
        >
          Assign training
        </Link>
      </div>
      </WorkspaceTopBarActions>

      <header className="min-w-0 pt-6">
        <h1 className="text-sn-2xl font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
          {greeting}
        </h1>
        <p className="mt-1.5 max-w-xl text-sn-base leading-normal text-[color:var(--t2)]">
          {focusSubtitle}
        </p>
      </header>

      {attention.length > 0 ? (
        <div
          className="flex flex-col gap-3 rounded-[14px] border border-[color:color-mix(in_oklab,var(--a)_28%,var(--line2))] bg-[color:color-mix(in_oklab,var(--a)_8%,var(--s1))] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
          role="status"
        >
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--a)_16%,var(--s1))] text-[color:var(--a)]">
              <AlertTriangle className="size-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-sn-sm font-semibold text-[color:var(--t1)]">
                {attention.length === 1
                  ? '1 rep needs your attention'
                  : `${attention.length} reps need your attention`}
              </p>
              <p className="mt-0.5 text-sn-xs leading-snug text-[color:var(--t2)]">
                Overdue work, missed practice, or open walkarounds. Open a rep to coach or assign training.
              </p>
            </div>
          </div>
          <Link
            href="/team"
            className="inline-flex shrink-0 items-center justify-center rounded-[10px] bg-[color:var(--blue)] px-3.5 py-2 text-sn-sm font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
          >
            Open My Team
          </Link>
        </div>
      ) : null}

      <AdminOverviewKpis query={kpiQuery} />

      {/* Coaching first — then money. Admins decide who to help before reviewing targets. */}
      <AdminOverviewHuddle query={kpiQuery} teamId={kpiTeamId} />

      <div className="grid min-w-0 grid-cols-1 items-stretch gap-4">
        <ScrollPop delayMs={80} className="flex min-h-0 min-w-0 flex-col">
        <section
          id="overview-attention"
          className={cn(REP_CARD_SURFACE, 'flex h-full scroll-mt-4 flex-col overflow-hidden')}
        >
          <div className={cn(ADMIN_CARD_PAD, 'pb-2')}>
            <h3 className="text-sn-lg font-semibold text-[color:var(--t1)]">Reps needing attention</h3>
            <p className="mt-0.5 text-sn-sm text-[color:var(--t2)]">
              {attention.length > 0
                ? `${attention.length} rep${attention.length === 1 ? '' : 's'} · ${Math.min(ATTENTION_SHOWN, attention.length)} shown`
                : 'Overdue assignments and missed practice show up here.'}
            </p>
          </div>
          {!kpiQuery.data ? (
            <div className="flex flex-1 items-center justify-center px-5 py-8 text-center text-sn-sm text-[color:var(--t2)]">
              {kpiQuery.isError ? (
                <button type="button" className={OUTLINE_BTN} onClick={() => void kpiQuery.refetch()}>
                  Couldn&apos;t load reps. Retry
                </button>
              ) : (
                'Loading reps…'
              )}
            </div>
          ) : attention.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 px-5 py-8 text-center">
              <span className="flex size-10 items-center justify-center rounded-full bg-[color:var(--bt)] text-[color:var(--blue)]">
                <Target className="size-5" aria-hidden />
              </span>
              <p className="text-sn-sm font-semibold text-[color:var(--t1)]">No coaching fires right now</p>
              <p className="max-w-[28ch] text-sn-xs leading-snug text-[color:var(--t2)]">
                When someone falls behind on practice or due work, they’ll appear here with a clear next step.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[22rem] border-collapse text-left">
                <thead>
                  <tr className={ADMIN_TABLE_HEAD}>
                    <th className="px-4 py-2 font-semibold sm:px-5">Rep</th>
                    <th className="px-2 py-2 font-semibold">Why</th>
                    <th className="px-4 py-2 text-right font-semibold sm:px-5">Next</th>
                  </tr>
                </thead>
                <tbody>
                  {attentionPreview.map((row) => (
                    <tr
                      key={row.id}
                      className="border-b border-[color:var(--line2)] last:border-0 transition-colors hover:bg-[color:var(--s3)]/40"
                    >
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
                            href={
                              row.id
                                ? `/team/members/${encodeURIComponent(row.id)}`
                                : '/team'
                            }
                            className="inline-flex items-center gap-0.5 text-[14px] font-medium text-[color:var(--blue)] transition-colors hover:text-[color:var(--blue-h)]"
                          >
                            Coach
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
                : 'Open My Team'}
              <span aria-hidden>→</span>
            </Link>
          </div>
        </section>
        </ScrollPop>
      </div>

      <ScrollPop delayMs={80}>
        <section
          aria-label="Team revenue"
          className={cn(
            REP_CARD_SURFACE,
            'overflow-hidden',
            hasAnyTargets && !hasSalesActivity &&
              'border-[color:color-mix(in_oklab,var(--a)_28%,var(--line2))]',
          )}
        >
        <div
          className={cn(
            'flex flex-wrap items-start justify-between gap-3 border-b border-[color:var(--line2)]',
            ADMIN_CARD_PAD,
            'pb-3',
          )}
        >
          <div className="min-w-0">
            <h2 className="text-sn-lg font-semibold tracking-[-0.01em] text-[color:var(--t1)]">
              Team revenue · {monthShort(year, month)}
            </h2>
            <p className="mt-0.5 text-sn-sm text-[color:var(--t2)]">
              Monthly targets, separate from this week’s practice metrics
            </p>
          </div>
          <button type="button" onClick={() => setTargetsOpen(true)} className={OUTLINE_BTN}>
            Manage targets
          </button>
        </div>

        {hasAnyTargets && !hasSalesActivity && !goalsQuery.isPending && !goalsQuery.isError ? (
          <div className="flex items-start gap-2.5 border-b border-[color:color-mix(in_oklab,var(--a)_22%,var(--line2))] bg-[color:color-mix(in_oklab,var(--a)_8%,var(--s1))] px-4 py-2.5 sm:px-5">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-[color:var(--a)]" aria-hidden />
            <p className="text-sn-xs leading-snug text-[color:var(--t1)]">
              <span className="font-semibold">Targets are set, but no sales are logged yet.</span>{' '}
              <span className="text-[color:var(--t2)]">
                Ask reps to report this month’s revenue so attainment updates.
              </span>
            </p>
          </div>
        ) : null}

        <div
          className={cn(
            'grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(11rem,0.9fr)] lg:items-stretch',
            ADMIN_CARD_PAD,
            'pt-5',
          )}
        >
          <div className="min-w-0">
            {goalsQuery.isPending ? (
              <div className="space-y-3" aria-busy>
                <div className="h-9 w-2/3 sn-sk rounded-md" />
                <div className="h-3 w-40 sn-sk rounded-md" />
              </div>
            ) : goalsQuery.isError ? (
              <p className="text-sn-sm text-[color:var(--t2)]">Could not load team revenue.</p>
            ) : !hasAnyTargets && !hasSalesActivity ? (
              <div className="space-y-2">
                <p className="text-sn-base font-semibold text-[color:var(--t1)]">No targets set for this month</p>
                <p className="max-w-md text-sn-sm leading-snug text-[color:var(--t2)]">
                  Use Manage targets to assign monthly goals. Revenue updates appear here as reps report.
                </p>
              </div>
            ) : (
              <>
                <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  <span
                    className={cn(
                      'text-[clamp(2.15rem,4.2vw,2.85rem)] font-semibold tabular-nums leading-none tracking-[-0.03em]',
                      hasSalesActivity ? 'text-[color:var(--t1)]' : 'text-[color:var(--a)]',
                    )}
                  >
                    {money(salesTotal)}
                  </span>
                  <span className="text-sn-base font-medium tabular-nums text-[color:var(--t2)]">
                    of{' '}
                    <span className="font-semibold text-[color:var(--t1)]">
                      {money(displayTargetTotal)}
                    </span>{' '}
                    target
                  </span>
                </p>

                <div className="mt-4">
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-sn-sm">
                    {hasSalesActivity ? (
                      <>
                        <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                          {salesPct}% achieved
                        </span>
                        <span className="text-[color:var(--t2)]">
                          <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                            {money(remaining)}
                          </span>{' '}
                          remaining
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="font-medium text-[color:var(--a)]">0% reported</span>
                        <span className="text-[color:var(--t2)]">
                          {money(displayTargetTotal)} still open
                        </span>
                      </>
                    )}
                  </div>
                  <GoalProgressSlider
                    value={displayTargetTotal}
                    min={targetSliderMin}
                    max={targetSliderMax}
                    step={targetSliderStep}
                    fillRatio={
                      displayTargetTotal > 0 ? Math.min(1, salesTotal / displayTargetTotal) : 0
                    }
                    tone={hasSalesActivity ? 'accent' : 'caution'}
                    disabled={(goals?.rows.length ?? 0) === 0}
                    busy={saveTeamTargetMutation.isPending}
                    ariaLabel="Drag to adjust team target"
                    mapRatioToValue={(ratio) => {
                      if (salesTotal > 0) {
                        const r = Math.max(0.05, Math.min(1, ratio));
                        return Math.round(salesTotal / r);
                      }
                      return Math.round(
                        targetSliderMin + ratio * (targetSliderMax - targetSliderMin),
                      );
                    }}
                    onChange={setDraftTargetTotal}
                    onCommit={(next) => {
                      setDraftTargetTotal(next);
                      if (Math.round(next) === Math.round(savedTargetTotal)) {
                        setDraftTargetTotal(null);
                        return;
                      }
                      saveTeamTargetMutation.mutate(next);
                    }}
                  />
                  <p className="mt-1.5 text-[11px] leading-snug text-[color:var(--t3)]">
                    Drag to adjust team target · saves for each rep when you release
                  </p>
                  {targetSaveError ? (
                    <p className="mt-1 text-sn-xs font-medium text-[color:var(--r)]" role="alert">
                      {targetSaveError}
                    </p>
                  ) : null}
                </div>
              </>
            )}
          </div>

          <div
            className={cn(
              'flex flex-col justify-center gap-1 rounded-[12px] border px-4 py-3.5',
              hasAnyTargets && !hasSalesActivity
                ? 'border-[color:color-mix(in_oklab,var(--a)_24%,var(--line2))] bg-[color:color-mix(in_oklab,var(--a)_7%,var(--s1))]'
                : 'border-[color:var(--line2)] bg-[color:var(--s2)]/55',
            )}
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[color:var(--t3)]">
              Reps reported
            </p>
            <p
              className={cn(
                'text-[clamp(1.5rem,2.8vw,1.85rem)] font-semibold tabular-nums leading-none tracking-[-0.02em]',
                hasSalesActivity ? 'text-[color:var(--t1)]' : 'text-[color:var(--a)]',
              )}
            >
              {goals?.repsReported ?? 0}
              <span className="text-sn-base font-medium text-[color:var(--t2)]">
                {' '}
                / {goals?.repsTotal ?? 0}
              </span>
            </p>
            <p className="text-sn-xs leading-snug text-[color:var(--t2)]">
              {hasSalesActivity
                ? reportedUpdated
                : (goals?.repsTotal ?? 0) > 0
                  ? 'Waiting on first update'
                  : 'No reps to report'}
            </p>
          </div>
        </div>
        <div className="border-t border-[color:var(--line2)] px-4 py-3 sm:px-5">
          <p className="flex items-start gap-1.5 text-sn-xs leading-snug text-[color:var(--t3)]">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Team target = sum of each rep’s assigned target. Figures update when reps report sales.
          </p>
        </div>
        </section>
      </ScrollPop>

      <ScrollPop delayMs={120}>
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
              <h3 className="text-sn-lg font-semibold text-[color:var(--t1)]">
                Sales and training by rep
              </h3>
              <p className="mt-0.5 text-sn-sm text-[color:var(--t2)]">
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
        <p className="mt-2 text-sn-xs text-[color:var(--t3)]">Revenue is rep reported</p>
        </section>
      </ScrollPop>

      <AdminManageTargetsDrawer
        open={targetsOpen}
        onOpenChange={setTargetsOpen}
        year={year}
        month={month}
      />
    </div>
  );
}
