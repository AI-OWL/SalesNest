'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, Bell, CheckCircle2, ChevronRight, Coffee } from 'lucide-react';

import type { EnhancedDashboardData, HatchRepProgressRow } from '@/features/hatch-admin/api';
import type { CommandCenterResponse, TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';
import { workspaceCopy } from '@/lib/branding/workspaceCopy';
import {
  buildWorkspaceSetupAttentionItems,
  shouldShowCourseCompletionAttention,
  type WorkspaceOnboardingPhase,
} from '@/lib/workspace/workspaceOnboardingCta';
import { cn } from '@/lib/utils';

/** Matches {@link CompanyDNACard} shell , workspace tokens from `tokens.css`. */
const shell =
  'rounded-[12px] border border-[color:var(--line)] bg-[color:var(--s2)] text-[color:var(--t1)] antialiased shadow-sm transition-[border-color] duration-150 ease-out [font-family:var(--font-inter),system-ui,sans-serif] hover:border-[color:var(--line2)]';
const muted = 'text-[color:var(--t2)]';

export type WorkspaceAttentionPanelProps = {
  cc: CommandCenterResponse;
  dashboard: EnhancedDashboardData;
  teamAnalytics: TeamAnalyticsLite;
  onboardingPhase?: WorkspaceOnboardingPhase;
  enrolledProgressReps?: readonly HatchRepProgressRow[];
  className?: string;
};

type AttentionTone = 'red' | 'amber';

type AttentionItem = {
  id: string;
  tone: AttentionTone;
  title: string;
  detail: string;
  highlight?: string;
  href?: string;
  ctaLabel: string;
};

/** Surface all actionable rows; panel body scrolls when this overflows. */
const ATTENTION_MAX = 24;

function heatmapLearnerEngagement(teamAnalytics: TeamAnalyticsLite): { trackedUsers: number; engagedUsers: number } {
  const heat = teamAnalytics?.heatmap ?? [];
  if (!heat.length) return { trackedUsers: 0, engagedUsers: 0 };
  const track = new Set(heat.map((h) => h.user_id));
  const engaged = new Set(
    heat
      .filter((h) => {
        const s = String(h.status || '').toLowerCase();
        return s === 'passed' || s === 'failed' || s === 'in_progress';
      })
      .map((h) => h.user_id),
  );
  return { trackedUsers: track.size, engagedUsers: engaged.size };
}

function lastCompletionPct(teamAnalytics: TeamAnalyticsLite): number | null {
  const s = teamAnalytics?.completion_over_time ?? [];
  if (!s.length) return null;
  const last = s[s.length - 1]?.completion_pct;
  return typeof last === 'number' && Number.isFinite(last) ? Math.round(last) : null;
}

function completionTrendDelta(teamAnalytics: TeamAnalyticsLite): number | null {
  const s = teamAnalytics?.completion_over_time ?? [];
  if (s.length < 8) return null;
  const recent = s.slice(-7).map((p) => p.completion_pct);
  const prev = s.slice(-14, -7).map((p) => p.completion_pct);
  if (!recent.length || !prev.length) return null;
  const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
  return Math.round((avg(recent) - avg(prev)) * 10) / 10;
}

function setupChecklistAttentionItems(dashboard: EnhancedDashboardData): AttentionItem[] {
  if (dashboard.setup_completed) return [];
  const items = [...(dashboard.checklist?.items ?? [])].sort((a, b) => a.order - b.order);
  const next = items.find((i) => !i.completed);
  if (!next) return [];
  const remaining = Math.max(0, (dashboard.checklist?.total_count ?? items.length) - (dashboard.checklist?.completed_count ?? 0));
  return [
    {
      id: `setup:${next.key}`,
      tone: 'amber',
      title: remaining === 1 ? 'One step until training begins' : `${remaining} steps until training begins`,
      detail: `Next up: ${next.label}`,
      href: next.route,
      ctaLabel: 'Continue',
    },
  ];
}

function buildAttentionItems(
  cc: CommandCenterResponse,
  dashboard: EnhancedDashboardData,
  teamAnalytics: TeamAnalyticsLite,
  onboardingPhase?: WorkspaceOnboardingPhase,
  enrolledProgressReps?: readonly HatchRepProgressRow[],
): AttentionItem[] {
  const out: AttentionItem[] = [];
  const push = (item: AttentionItem) => {
    if (out.length < ATTENTION_MAX) out.push(item);
  };

  for (const item of setupChecklistAttentionItems(dashboard)) {
    if (onboardingPhase === 'invite_team') continue;
    push(item);
  }

  const heatmap = teamAnalytics?.heatmap ?? [];
  const { trackedUsers, engagedUsers } = heatmapLearnerEngagement(teamAnalytics);
  const moduleCount = dashboard.course_summary.module_count ?? 0;
  const completionSignals = {
    onboardingPhase,
    teamAnalytics,
    totalEnrolled: dashboard.team_stats.total_enrolled,
    inProgress: dashboard.team_stats.in_progress,
    completed: dashboard.team_stats.completed,
    graduated: dashboard.team_stats.graduated,
    enrolledProgressReps,
  };

  for (const item of buildWorkspaceSetupAttentionItems(onboardingPhase, moduleCount)) {
    push({
      id: item.id,
      tone: 'amber',
      title: item.title,
      detail: item.detail,
      href: item.href,
      ctaLabel:
        item.id === 'setup-invite-rep'
          ? 'Invite'
          : item.id === 'setup-assign-course'
            ? 'Assign'
            : 'Create',
    });
  }

  if (!cc.company_dna_ready && !dashboard.setup_completed && out.length < ATTENTION_MAX) {
    push({
      id: 'company-dna',
      tone: 'red',
      title: 'Finish your company profile',
      detail: 'Add product, buyers, and objections so courses and coaching stay accurate.',
      href: '/companydna',
      ctaLabel: 'Complete',
    });
  }

  if (heatmap.length > 0 && engagedUsers === 0 && out.length < ATTENTION_MAX) {
    push({
      id: 'module-throughput',
      tone: 'red',
      title: 'Reps have not started modules',
      highlight:
        trackedUsers > 0
          ? `${trackedUsers} rep${trackedUsers === 1 ? '' : 's'} assigned`
          : undefined,
      detail:
        trackedUsers > 0
          ? ' , confirm enrollments and help them open the first module.'
          : 'Assign a course so reps can start practice.',
      href: '/library',
      ctaLabel: 'Open library',
    });
  }

  const trendDelta = completionTrendDelta(teamAnalytics);
  if (trendDelta != null && trendDelta <= -6 && out.length < ATTENTION_MAX) {
    push({
      id: 'completion-drop',
      tone: 'red',
      title: 'Completion trend is dropping',
      highlight: `${Math.abs(trendDelta)}% week over week`,
      detail: ' , review blockers and rebalance workloads.',
      href: '/analytics',
      ctaLabel: 'Review',
    });
  }

  const seriesPct = lastCompletionPct(teamAnalytics);
  const statsPct = Math.round(dashboard.team_stats?.avg_progress_percent ?? 0);
  const cohortPct = seriesPct !== null ? seriesPct : statsPct;
  if (
    cohortPct < 40 &&
    shouldShowCourseCompletionAttention(completionSignals) &&
    out.length < ATTENTION_MAX
  ) {
    push({
      id: 'course-completion',
      tone: 'amber',
      title: 'Course completion is low',
      highlight: `Team average ${cohortPct}%`,
      detail: ' , follow up with reps under 40% for two weeks.',
      href: '/analytics',
      ctaLabel: 'Review',
    });
  }

  const byRep = new Map<string, { name: string; statuses: string[]; scores: number[] }>();
  for (const cell of heatmap) {
    const row = byRep.get(cell.user_id) ?? { name: cell.rep_name || 'Rep', statuses: [], scores: [] };
    row.statuses.push(String(cell.status || ''));
    if (typeof cell.score === 'number' && Number.isFinite(cell.score)) row.scores.push(cell.score);
    byRep.set(cell.user_id, row);
  }
  for (const [userId, rep] of byRep.entries()) {
    if (out.length >= ATTENTION_MAX) break;
    const hasStarted = rep.statuses.some((s) => ['passed', 'failed', 'in_progress'].includes(s));
    if (!hasStarted) {
      push({
        id: `stalled:${userId}`,
        tone: 'red',
        title: `${rep.name} has not started`,
        detail: 'Assigned but no module activity yet , confirm the first step with them.',
        href: '/team?tab=rankings',
        ctaLabel: 'View rep',
      });
    }
  }

  const moduleTotals = new Map<string, { title: string; assigned: number; started: number }>();
  for (const cell of heatmap) {
    const m = moduleTotals.get(cell.module_id) ?? { title: cell.module_title, assigned: 0, started: 0 };
    m.assigned += 1;
    if (['passed', 'failed', 'in_progress'].includes(String(cell.status || '').toLowerCase())) m.started += 1;
    moduleTotals.set(cell.module_id, m);
  }
  const bottleneck = [...moduleTotals.values()]
    .filter((m) => m.assigned >= 3)
    .map((m) => ({ ...m, startRate: m.started / m.assigned }))
    .sort((a, b) => a.startRate - b.startRate)[0];
  if (bottleneck && bottleneck.startRate < 0.35 && out.length < ATTENTION_MAX) {
    push({
      id: 'module-bottleneck',
      tone: 'amber',
      title: `Low start rate · ${bottleneck.title}`,
      highlight: `${Math.round(bottleneck.startRate * 100)}% started`,
      detail: ' , simplify module entry and kickoff expectations.',
      href: '/library',
      ctaLabel: 'Open library',
    });
  }

  const lowScoreCount = (teamAnalytics?.score_distribution ?? [])
    .filter((b) => b.label === '0-20' || b.label === '20-40')
    .reduce((sum, b) => sum + b.count, 0);
  if (lowScoreCount >= 3 && out.length < ATTENTION_MAX) {
    push({
      id: 'low-score-cluster',
      tone: 'amber',
      title: 'Low-score cluster detected',
      highlight: `${lowScoreCount} reps below 40`,
      detail: ' , run objection and discovery calibration this week.',
      href: '/analytics',
      ctaLabel: 'Review',
    });
  }

  return dedupeAttentionItems(out);
}

/** Drop duplicate destinations and overlapping early-setup prompts. */
function dedupeAttentionItems(items: AttentionItem[]): AttentionItem[] {
  const seenHrefs = new Set<string>();
  const seenIds = new Set<string>();
  const out: AttentionItem[] = [];

  for (const item of items) {
    if (seenIds.has(item.id)) continue;
    if (item.href) {
      const hrefKey = item.href.split('?')[0] ?? item.href;
      if (seenHrefs.has(hrefKey)) continue;
      seenHrefs.add(hrefKey);
    }
    seenIds.add(item.id);
    out.push(item);
  }

  return out;
}

const rowMotion = {
  initial: { opacity: 0, y: 4 },
  animate: { opacity: 1, y: 0 },
};

/** Dense manager queue , workspace tokens + Note `variant="workspace"`. */
export function WorkspaceAttentionPanel({
  cc,
  dashboard,
  teamAnalytics,
  onboardingPhase,
  enrolledProgressReps,
  className,
}: WorkspaceAttentionPanelProps) {
  const items = useMemo(
    () => buildAttentionItems(cc, dashboard, teamAnalytics, onboardingPhase, enrolledProgressReps),
    [cc, dashboard, teamAnalytics, onboardingPhase, enrolledProgressReps],
  );
  const count = items.length;
  const busy = count > 0;
  const primaryItem = items[0];

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className={cn('mx-auto flex min-h-0 w-full max-w-[600px] min-w-0 flex-1 flex-col overflow-hidden', shell, className)}
    >
      <header className="shrink-0 border-b border-[color:var(--line)] px-5 py-4">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)]',
              busy ? 'text-[color:var(--a)]' : 'text-[color:var(--g)]',
            )}
          >
            <Bell className="size-3.5 stroke-[2]" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                {busy ? 'Needs attention' : 'Workspace status'}
              </h3>
              {busy ? (
                <span className={cn('text-[12px] tabular-nums', muted)}>
                  {count} action{count === 1 ? '' : 's'}
                </span>
              ) : (
                <span className="text-[12px] font-medium text-[color:var(--g)]">All clear</span>
              )}
            </div>
            {busy ? (
              <p className={cn('mt-0.5 text-[12px] leading-snug', muted)}>
                Work through these in order , each opens the right place to fix it.
              </p>
            ) : null}
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-5 pb-3 pt-3">
        {!busy ? (
          <EmptyCaughtUp />
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div
              className="scrollbar-thin max-h-[min(460px,54vh)] min-h-[200px] flex-1 overflow-x-hidden overflow-y-auto pr-0.5 [scrollbar-color:var(--line2)_var(--s1)]"
              role="region"
              aria-label="Attention items scrollable list"
            >
              <ul className="flex flex-col gap-1.5 pb-1">
                {items.map((item, i) => (
                  <motion.li
                    key={item.id}
                    className="list-none p-0"
                    {...rowMotion}
                    transition={{ duration: 0.16, delay: Math.min(i * 0.02, 0.28) }}
                  >
                    <AttentionActionRow item={item} index={i} />
                  </motion.li>
                ))}
              </ul>
            </div>
            {count > 5 ? (
              <p className={cn('mt-2 shrink-0 text-center text-[10px] uppercase tracking-[0.08em]', muted)}>Scroll for more</p>
            ) : null}
          </div>
        )}
      </div>

      <div className="flex shrink-0 flex-col gap-3 border-t border-[color:var(--line)] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <p className={cn('m-0 text-[11px] leading-snug', muted)}>{workspaceCopy.attentionFooter}</p>
        {busy && primaryItem?.href ? (
          <Link
            href={primaryItem.href}
            className="inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold text-[color:var(--blue)] transition-colors hover:text-[color:var(--blue-h)]"
          >
            {primaryItem.ctaLabel}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        ) : (
          <div className="flex shrink-0 items-center gap-2 text-[12px]">
            <Link href="/team" className="font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]">
              Team
            </Link>
            <span className="text-[color:var(--line2)]" aria-hidden>
              ·
            </span>
            <Link
              href="/analytics"
              className="font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]"
            >
              Analytics
            </Link>
          </div>
        )}
      </div>
    </motion.div>
  );
}

function EmptyCaughtUp() {
  return (
    <div className="flex min-h-[min(260px,calc(100%-1rem))] flex-1 flex-col items-center justify-center gap-4 px-1 py-6 text-center">
      <div className="mx-auto w-full max-w-[min(100%,360px)] rounded-[12px] border border-[color:var(--gb)] bg-[color:var(--gt)] px-4 py-6 text-center shadow-sm">
        <CheckCircle2 className="mx-auto size-12 text-[color:var(--g)]" aria-hidden strokeWidth={1.5} />
        <p className="mt-3 text-[15px] font-semibold text-[color:var(--t1)]">You&apos;re all caught up</p>
        <p className={cn('mt-1.5 text-[13px] leading-relaxed', muted)}>
          No urgent coaching actions required for your team right now.
        </p>
        <Coffee className="mx-auto mt-4 size-9 text-[color:var(--t3)]" aria-hidden strokeWidth={1.25} />
      </div>
    </div>
  );
}

function AttentionActionRow({ item, index }: { item: AttentionItem; index: number }) {
  const row = (
    <div
      className={cn(
        'group flex min-w-0 items-center gap-3 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s3)]/60 px-3.5 py-3 transition-[border-color,background-color] duration-150',
        item.href && 'cursor-pointer hover:border-[color:var(--line)] hover:bg-[color:var(--s4)]/45',
      )}
    >
      <span
        className={cn(
          'flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold tabular-nums',
          item.tone === 'red'
            ? 'bg-[color:var(--rt)] text-[color:var(--r)]'
            : 'bg-[color:var(--at)] text-[color:var(--a)]',
        )}
        aria-hidden
      >
        {index + 1}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium leading-snug text-[color:var(--t1)]">{item.title}</p>
        <p className="mt-0.5 text-[12px] leading-snug text-[color:var(--t2)]">
          {item.highlight ? (
            <>
              <span className="font-medium tabular-nums text-[color:var(--t1)]">{item.highlight}</span>
              {item.detail}
            </>
          ) : (
            item.detail
          )}
        </p>
      </div>
      <span className="flex shrink-0 items-center gap-0.5 text-[12px] font-medium text-[color:var(--blue)] transition-colors group-hover:text-[color:var(--blue-h)]">
        <span className="hidden sm:inline">{item.ctaLabel}</span>
        <ChevronRight className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
      </span>
    </div>
  );

  if (!item.href) return row;

  return (
    <Link
      href={item.href}
      className="block min-w-0 rounded-[10px] outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s2)]"
    >
      {row}
    </Link>
  );
}
