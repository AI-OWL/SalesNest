'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  CalendarDays,
  Info,
  Plus,
  Search,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import { fetchTeam } from '@/features/teams/api';
import type { EnhancedDashboardData, HatchRepProgressRow } from '@/features/hatch-admin/api';
import type {
  CommandCenterResponse,
  TeamAnalyticsLite,
} from '@/features/hatch-admin/types/commandCenterTypes';
import {
  APP_FILTER_SELECT_CONTENT,
  APP_FILTER_SELECT_ITEM,
  APP_FILTER_SELECT_TRIGGER,
  WORKSPACE_KPI_ICON_SHELL,
} from '@/components/hatch/hatchUiTokens';
import {
  REP_CARD_SURFACE,
} from '@/features/home/RepOverviewCardShell';
import { AdminManageTargetsDrawer } from '@/components/workspace/AdminManageTargetsDrawer';
import { ScrollPop } from '@/components/ui/scroll-pop';
import {
  OverviewKpiAttentionVisual,
  OverviewKpiGoalTicks,
  OverviewKpiProgressTrack,
  OverviewKpiScoreBars,
  OverviewWeekGlanceCard,
  overviewKpiBarHeights,
  type OverviewKpiTone,
} from '@/components/workspace/OverviewWeekGlanceKpi';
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
import type { WorkBoardItem, WorkBoardSummary } from '@/features/work-board/api';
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

const ADMIN_CARD_PAD = 'p-4 sm:p-5';
const ADMIN_TABLE_HEAD =
  'bg-[color:var(--s3)] text-[11px] font-semibold uppercase tracking-[0.04em] text-[color:var(--t3)]';

const PILL_WARN =
  'inline-flex rounded-full bg-[color:var(--at)] px-2.5 py-0.5 text-[12px] font-medium text-[color:var(--a)]';
const PILL_OK =
  'inline-flex rounded-full bg-[color:var(--gt)] px-2.5 py-0.5 text-[12px] font-medium text-[color:var(--g)]';
const PILL_DELTA_UP =
  'inline-flex items-center gap-0.5 rounded-full bg-[color:var(--gt)] px-2 py-0.5 text-[12px] font-semibold tabular-nums text-[color:var(--g)] ring-1 ring-inset ring-[color:var(--gb)]';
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

export function AdminTeamOverview({
  dashboard,
  displayFirstName = 'there',
  cc,
  teamAnalytics,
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
  const companyName = dashboard.organization_name?.trim() || '';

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

  const teamMembersLoading =
    selectedTeam.id !== orgTeamId &&
    (customTeamMembersQuery.isPending || !customTeamMembersQuery.isFetched);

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

  const scopedHeatmap = useMemo(() => {
    const heat = teamAnalytics?.heatmap ?? [];
    if (!teamMemberIds) return heat;
    return heat.filter((c) => teamMemberIds.has(String(c.user_id).toLowerCase()));
  }, [teamAnalytics?.heatmap, teamMemberIds]);

  const heatmapSessionsByUser = useMemo(() => {
    const map = new Map<string, number[]>();
    for (const cell of scopedHeatmap) {
      const uid = String(cell.user_id).toLowerCase();
      if (typeof cell.score !== 'number' || !Number.isFinite(cell.score)) continue;
      const bucket = map.get(uid) ?? [];
      bucket.push(cell.score);
      map.set(uid, bucket);
    }
    return map;
  }, [scopedHeatmap]);

  const enrolledScoped = useMemo(() => {
    return (enrolledProgressReps ?? []).filter(
      (r) => r.user_id && (!teamMemberIds || teamMemberIds.has(String(r.user_id).toLowerCase())),
    );
  }, [enrolledProgressReps, teamMemberIds]);

  const practiceReps = useMemo(() => {
    const repDetailById = new Map(
      (cc.rep_details ?? [])
        .filter((r) => r.user_id)
        .map((r) => [String(r.user_id).toLowerCase(), r] as const),
    );
    return overviewRepRows.map((row) => {
      const detail = repDetailById.get(row.user_id);
      const heatScores = heatmapSessionsByUser.get(row.user_id) ?? [];
      const histScores = (detail?.session_history ?? [])
        .map((h) => h.score)
        .filter((n) => Number.isFinite(n));
      const scores = histScores.length ? histScores : heatScores;
      const sessionsCount = Math.max(detail?.sessionsCount ?? 0, scores.length, row.sessionsCount);
      const session_history =
        (detail?.session_history?.length ?? 0) > 0
          ? detail!.session_history!
          : scores.map((score, i) => ({ label: `Session ${i + 1}`, score }));
      return {
        ...row,
        sessionsCount,
        session_history,
        dimensions: detail?.dimensions ?? row.dimensions,
      };
    });
  }, [overviewRepRows, cc.rep_details, heatmapSessionsByUser]);

  const eligible = useMemo(
    () =>
      Math.max(
        overviewRepRows.length,
        goalRowsScoped.length,
        goalsQuery.data?.repsTotal ?? 0,
        dashboard.team_stats?.total_enrolled ?? 0,
        teamAnalytics?.workspace_kpis?.enrolled ?? 0,
        enrolledScoped.length,
        teamMemberIds?.size ?? 0,
      ),
    [
      overviewRepRows.length,
      goalRowsScoped.length,
      goalsQuery.data?.repsTotal,
      dashboard.team_stats?.total_enrolled,
      teamAnalytics?.workspace_kpis?.enrolled,
      enrolledScoped.length,
      teamMemberIds,
    ],
  );

  const practiced = useMemo(() => {
    const goal = DEFAULT_WEEKLY_PRACTICE_GOAL;
    const meeting = practiceReps.filter((r) => r.sessionsCount >= goal).length;
    return { meeting, eligible, goal };
  }, [practiceReps, eligible]);

  const practiceScores = useMemo(() => {
    const scores = practiceReps
      .map((r) => {
        const hist = r.session_history ?? [];
        if (!hist.length) return null;
        const recent = hist.slice(-5).map((h) => h.score).filter((n) => Number.isFinite(n));
        if (!recent.length) return null;
        return recent.reduce((a, b) => a + b, 0) / recent.length;
      })
      .filter((n): n is number => n != null);
    if (!scores.length) {
      const fromProgress = enrolledScoped
        .map((r) => r.avg_score)
        .filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
      const completion = teamAnalytics?.workspace_kpis?.avg_completion;
      if (!fromProgress.length && !(typeof completion === 'number' && completion > 0)) {
        return { avg: null as number | null, delta: null as number | null, trend: undefined as number[] | undefined };
      }
      if (fromProgress.length) {
        return {
          avg: Math.round(fromProgress.reduce((a, b) => a + b, 0) / fromProgress.length),
          delta: teamAnalytics?.workspace_kpis?.avg_completion_delta ?? null,
          trend: undefined,
        };
      }
      return {
        avg: Math.round(completion!),
        delta: teamAnalytics?.workspace_kpis?.avg_completion_delta ?? null,
        trend: undefined,
      };
    }
    const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
    const prior: number[] = [];
    const recent: number[] = [];
    for (const r of practiceReps) {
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
        : teamAnalytics?.workspace_kpis?.sessions_delta ?? null;

    const maxLen = Math.max(
      0,
      ...practiceReps.map((r) => (r.session_history ?? []).filter((h) => Number.isFinite(h.score)).length),
    );
    const trend: number[] = [];
    for (let i = 0; i < Math.min(maxLen, 8); i += 1) {
      const bucket: number[] = [];
      for (const r of practiceReps) {
        const hist = (r.session_history ?? [])
          .map((h) => h.score)
          .filter((n) => Number.isFinite(n));
        const idx = hist.length - Math.min(maxLen, 8) + i;
        if (idx >= 0 && idx < hist.length) bucket.push(hist[idx]!);
      }
      if (bucket.length) trend.push(Math.round(bucket.reduce((a, b) => a + b, 0) / bucket.length));
    }
    const trendSeries =
      trend.length >= 2
        ? trend
        : delta != null
          ? [Math.max(0, avg - delta), avg]
          : undefined;

    return { avg, delta, trend: trendSeries };
  }, [practiceReps, enrolledScoped, teamAnalytics?.workspace_kpis]);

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
    for (const r of practiceReps) {
      const id = r.user_id ?? r.name;
      const reasons: AttentionReason[] = [];
      const overdue = r.user_id
        ? overdueByUser.get(r.user_id) ??
          overdueByUser.get(String(r.user_id).toLowerCase()) ??
          0
        : 0;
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
  }, [practiceReps, boardItemsQuery.data]);

  /** Highest → lowest for display; lowest bar uses amber. */
  const skills = useMemo(() => {
    const radar = (cc.skill_radar_reps ?? []).filter((r) =>
      teamMemberIds
        ? Boolean(r.user_id && teamMemberIds.has(String(r.user_id).toLowerCase()))
        : true,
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
  const lowestSkill = skills.length ? skills[skills.length - 1]! : null;

  const teamOptions = teams;

  const practiceGoalPct =
    practiced.eligible > 0
      ? Math.round((practiced.meeting / Math.max(practiced.eligible, 1)) * 100)
      : 0;

  const workspacePracticeSessions = teamAnalytics?.workspace_kpis?.sessions ?? 0;

  const kpiLoading =
    teamsLoading ||
    teamMembersLoading ||
    (Boolean(userId) && goalsQuery.isPending && !goalsQuery.data);

  const practiceScoreDelta =
    practiceScores.avg != null && practiceScores.delta != null && practiceScores.delta !== 0
      ? `${practiceScores.delta > 0 ? '+' : ''}${practiceScores.delta}`
      : undefined;

  const practiceScoreTone: OverviewKpiTone =
    practiceScores.delta == null || practiceScores.delta === 0
      ? 'neutral'
      : practiceScores.delta > 0
        ? 'up'
        : 'down';

  const practiceScoreBarHeights = useMemo(
    () => overviewKpiBarHeights(practiceScores.trend),
    [practiceScores.trend],
  );

  const meetingGoalTickFilled =
    practiced.eligible > 0
      ? Math.min(5, Math.max(0, Math.round((practiced.meeting / practiced.eligible) * 5)))
      : 0;

  const practiceMeetingCaption =
    practiced.eligible > 0
      ? practiced.meeting === 0
        ? workspacePracticeSessions > 0
          ? `${workspacePracticeSessions} session${workspacePracticeSessions === 1 ? '' : 's'} in range · goal is ${DEFAULT_WEEKLY_PRACTICE_GOAL}+ each`
          : `0% · goal is ${DEFAULT_WEEKLY_PRACTICE_GOAL}+ sessions per rep`
        : `${practiceGoalPct}% of eligible reps`
      : 'Invite or enroll reps to track this';

  const practiceScoreCaption =
    practiceScores.avg != null && practiceScores.avg > 0
      ? practiceScores.delta != null
        ? 'Vs previous period'
        : enrolledScoped.length && heatmapSessionsByUser.size === 0
          ? 'From course progress average'
          : 'From recent scored sessions'
      : 'No scored practice yet';

  const assignmentsCaption =
    assignments.dueSoon > 0
      ? `${assignments.onTime} of ${assignments.dueSoon} due this week`
      : 'Nothing due this week';

  const attentionCaption =
    attention.length > 0
      ? attention.length === 1
        ? '1 rep overdue or behind'
        : `${attention.length} reps overdue or behind`
      : 'Everyone on track this week';

  const focusSubtitle = useMemo(() => {
    if (attention.length > 0) {
      return attention.length === 1
        ? '1 rep needs support this week. Start with them below.'
        : `${attention.length} reps need support this week. Start with them below.`;
    }
    if (practiced.eligible > 0 && practiced.meeting === 0) {
      return 'No one has hit the weekly practice goal yet. Assign a short role play to get momentum.';
    }
    return 'Start with coaching signals, then check monthly revenue.';
  }, [attention.length, practiced.eligible, practiced.meeting]);

  const hasAnyTargets = (goals?.targetTotal ?? 0) > 0;
  const hasSalesActivity = (goals?.salesTotal ?? 0) > 0 || (goals?.repsReported ?? 0) > 0;

  return (
    <div className="flex min-w-0 flex-col gap-5 pb-6">
      <header className="flex flex-wrap items-start justify-between gap-4 pt-6">
        <div className="min-w-0">
          {companyName ? (
            <p className="text-sn-sm font-medium text-[color:var(--t2)]">{companyName}</p>
          ) : null}
          <p className="mt-1 text-sn-xs font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
            Admin
          </p>
          <h1 className="mt-1 text-sn-2xl font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
            {greeting}
          </h1>
          <p className="mt-1.5 max-w-xl text-sn-base leading-normal text-[color:var(--t2)]">
            {focusSubtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <Select
              value={selectedTeam.id}
              onValueChange={(id) => {
                const next = teamOptions.find((t) => t.id === id);
                if (next) setSelectedTeam(next);
              }}
              disabled={teamsLoading}
            >
              <SelectTrigger
                className={cn(APP_FILTER_SELECT_TRIGGER, 'min-w-[10.5rem]')}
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
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--blue)] transition-colors hover:bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s1))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35"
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
              className={cn(APP_FILTER_SELECT_TRIGGER, 'min-w-[10.5rem]')}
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
                Overdue work or missed practice this week. Open a rep to coach or assign training.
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

      <section aria-label="This week at a glance" className="flex min-w-0 flex-col gap-2.5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <p className="text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
            This week at a glance
          </p>
          <p className="text-sn-xs text-[color:var(--t3)]">
            Practice goal · {DEFAULT_WEEKLY_PRACTICE_GOAL} sessions
          </p>
        </div>
        <div className="grid min-w-0 grid-cols-1 items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <OverviewWeekGlanceCard
            title="Meeting practice goals"
            valueMain={String(practiced.meeting)}
            valueSuffix={practiced.eligible > 0 ? `of ${practiced.eligible}` : undefined}
            valueAriaLabel={
              practiced.eligible > 0
                ? `${practiced.meeting} of ${practiced.eligible}`
                : String(practiced.meeting)
            }
            caption={practiceMeetingCaption}
            explain={{
              meaning: `Share of eligible reps who met the weekly practice goal (${DEFAULT_WEEKLY_PRACTICE_GOAL}+ scored sessions this week).`,
            }}
            headerIcon={Target}
            headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.sky}
            loading={kpiLoading}
            visual={<OverviewKpiGoalTicks filled={meetingGoalTickFilled} />}
          />
          <OverviewWeekGlanceCard
            title="Team practice score"
            valueMain={
              practiceScores.avg != null && practiceScores.avg > 0
                ? String(practiceScores.avg)
                : '0'
            }
            valueSuffix="/100"
            valueAriaLabel={
              practiceScores.avg != null && practiceScores.avg > 0
                ? `${practiceScores.avg} out of 100`
                : '0 out of 100'
            }
            caption={practiceScoreCaption}
            deltaDisplay={practiceScoreDelta}
            tone={practiceScoreTone}
            explain={{
              meaning:
                'Average of recent scored practice vs the prior half of each rep’s history in the selected team.',
            }}
            headerIcon={TrendingUp}
            headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.emerald}
            loading={kpiLoading}
            visual={<OverviewKpiScoreBars heights={practiceScoreBarHeights} />}
          />
          <OverviewWeekGlanceCard
            title="Assignments on time"
            valueMain={assignments.pct != null ? String(assignments.pct) : '0'}
            valueSuffix="%"
            valueAriaLabel={
              assignments.pct != null ? `${assignments.pct} percent` : '0 percent'
            }
            caption={assignmentsCaption}
            explain={{
              meaning:
                'Share of open assignments with due dates that are still on time this week.',
            }}
            headerIcon={CalendarDays}
            headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.blue}
            loading={kpiLoading}
            visual={
              <OverviewKpiProgressTrack
                pct={assignments.pct != null ? assignments.pct : 0}
              />
            }
          />
          <OverviewWeekGlanceCard
            title="Needs attention"
            valueMain={String(attention.length)}
            valueAriaLabel={
              attention.length === 1 ? '1 rep' : `${attention.length} reps`
            }
            caption={attentionCaption}
            tone={attention.length > 0 ? 'down' : 'neutral'}
            valueClassName={attention.length > 0 ? 'text-[color:var(--a)]' : undefined}
            className={
              attention.length > 0
                ? 'border-[color:color-mix(in_oklab,var(--a)_32%,var(--line2))] bg-[color:color-mix(in_oklab,var(--a)_6%,var(--s1))]'
                : undefined
            }
            explain={{
              meaning:
                'Reps with overdue assignments or missed weekly practice goals in the selected team.',
            }}
            headerIcon={AlertTriangle}
            headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.amber}
            loading={kpiLoading}
            visual={
              <OverviewKpiAttentionVisual
                preview={attention.length > 0 ? attentionPreview : []}
              />
            }
            onClick={
              attention.length > 0
                ? () => {
                    document
                      .getElementById('overview-attention')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }
                : undefined
            }
            ariaLabel={attention.length > 0 ? 'Jump to reps needing attention' : undefined}
          />
        </div>
      </section>

      {/* Coaching first — then money. Admins decide who to help before reviewing targets. */}
      <div className="grid min-w-0 grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
        <ScrollPop delayMs={0} className="flex min-h-0 min-w-0 flex-col">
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
          {attention.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 px-5 py-8 text-center">
              <span className="flex size-10 items-center justify-center rounded-full bg-[color:var(--gt)] text-[color:var(--g)]">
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

        <ScrollPop delayMs={60} className="flex min-h-0 min-w-0 flex-col">
        <section className={cn(REP_CARD_SURFACE, 'flex h-full flex-col')}>
          <div className={cn(ADMIN_CARD_PAD, 'pb-3')}>
            <h3 className="text-sn-lg font-semibold text-[color:var(--t1)]">Where to focus training</h3>
            <p className="mt-0.5 text-sn-sm text-[color:var(--t2)]">
              Team averages from recent scored practice
            </p>
          </div>
          <div className={cn('flex flex-1 flex-col gap-3.5', ADMIN_CARD_PAD, 'pt-0')}>
            {skills.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 py-6 text-center">
                <p className="text-sn-sm font-semibold text-[color:var(--t1)]">Not enough scored practice yet</p>
                <p className="max-w-[32ch] text-sn-xs leading-snug text-[color:var(--t2)]">
                  After a few scored sessions, you’ll see which skills to coach first.
                </p>
                <Link href="/library?tab=courses" className={cn(OUTLINE_BTN, 'mt-2')}>
                  Assign training
                </Link>
              </div>
            ) : (
              <>
                <div className="flex h-16 items-end gap-1.5" aria-hidden>
                  {skills.map((skill, i) => {
                    const isLowest = lowestSkill?.name === skill.name;
                    const h = Math.max(10, Math.min(100, skill.score));
                    return (
                      <motion.div
                        key={skill.name}
                        className={cn(
                          'min-w-0 flex-1 rounded-t-md',
                          isLowest ? 'bg-[color:var(--a)]' : 'bg-[color:var(--blue)]',
                        )}
                        initial={reduceMotion ? { height: `${h}%` } : { height: 0 }}
                        animate={{ height: `${h}%` }}
                        transition={{
                          duration: 0.85,
                          delay: reduceMotion ? 0 : 0.2 + i * 0.05,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        title={`${skill.name}: ${skill.score}`}
                      />
                    );
                  })}
                </div>
                <ul className="flex flex-col gap-1.5">
                  {skills.map((skill) => {
                    const isLowest = lowestSkill?.name === skill.name;
                    return (
                      <li
                        key={skill.name}
                        className="flex items-center justify-between gap-3 text-sn-sm"
                      >
                        <span
                          className={cn(
                            'min-w-0 truncate font-medium',
                            isLowest ? 'text-[color:var(--a)]' : 'text-[color:var(--t1)]',
                          )}
                        >
                          {skill.name}
                          {isLowest ? (
                            <span className="ml-1.5 text-sn-xs font-normal text-[color:var(--a)]">
                              · coach first
                            </span>
                          ) : null}
                        </span>
                        <span className="shrink-0 tabular-nums font-semibold text-[color:var(--t1)]">
                          {skill.score}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                {lowestSkill ? (
                  <p className="flex items-start gap-1.5 text-sn-xs leading-snug text-[color:var(--t2)]">
                    <Info className="mt-0.5 size-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
                    Lowest skill right now: {lowestSkill.name}. Assign focused practice to close the gap.
                  </p>
                ) : null}
                <Link
                  href="/analytics?section=team&teamTab=skills"
                  className={cn(OUTLINE_BTN, 'mt-1 w-fit self-start')}
                >
                  Open skill analytics
                </Link>
              </>
            )}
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
