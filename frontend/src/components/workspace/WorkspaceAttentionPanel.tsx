'use client';

import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Bell, CheckCircle2 } from 'lucide-react';

import type { EnhancedDashboardData, HatchRepProgressRow } from '@/features/hatch-admin/api';
import type { CommandCenterResponse, TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';
import { InsightSidePanel, type InsightFact } from '@/components/analytics/InsightSidePanel';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import {
  buildWorkspaceSetupAttentionItems,
  shouldShowCourseCompletionAttention,
  type WorkspaceOnboardingPhase,
} from '@/lib/workspace/workspaceOnboardingCta';
import { cn } from '@/lib/utils';

/** Matches {@link CompanyDNACard} shell — workspace tokens from `tokens.css`. */
const shell =
  'rounded-[12px] border border-[color:var(--line)] bg-[color:var(--s2)] text-[color:var(--t1)] antialiased shadow-sm transition-[border-color] duration-150 ease-out hover:border-[color:var(--line2)]';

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
          ? ' — confirm enrollments and help them open the first module.'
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
      detail: ' — review blockers and rebalance workloads.',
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
      detail: ' — follow up with reps under 40% for two weeks.',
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
        detail: 'Assigned but no module activity yet — confirm the first step with them.',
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
      detail: ' — simplify module entry and kickoff expectations.',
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
      title: 'Low score cluster detected',
      highlight: `${lowScoreCount} reps below 40`,
      detail: ' — run objection and discovery calibration this week.',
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

const ATTENTION_PAGE_SIZE = 4;

function attentionMetric(item: AttentionItem): string | null {
  const src = `${item.highlight ?? ''} ${item.detail}`;
  const pct = src.match(/(\d+(?:\.\d+)?%)/);
  return pct?.[1] ?? null;
}

function attentionReview(
  item: AttentionItem,
  dashboard: EnhancedDashboardData,
): { value?: string; summary: string; facts: InsightFact[]; learn: string[] } {
  const stats = dashboard.team_stats;
  const facts: InsightFact[] = [
    { label: 'Enrolled', detail: String(stats?.total_enrolled ?? 0) },
    { label: 'In progress', detail: String(stats?.in_progress ?? 0) },
    { label: 'Completed', detail: String(stats?.completed ?? 0) },
    { label: 'Graduated', detail: String(stats?.graduated ?? 0) },
  ];
  const metric = attentionMetric(item);
  const sentence = [item.highlight, item.detail]
    .filter(Boolean)
    .join('')
    .replace(/^\s*—\s*/, '')
    .trim();

  if (item.id === 'course-completion') {
    return {
      value: metric ?? undefined,
      summary: 'Average course progress is low enough that reps are unlikely to finish on their own.',
      facts,
      learn: [
        'Open reps under 40% and assign the next module.',
        'Use one short practice this week.',
      ],
    };
  }
  if (item.id === 'completion-drop') {
    return {
      value: metric ?? undefined,
      summary: 'Completion fell compared with the previous week.',
      facts,
      learn: ['See which modules stalled.', 'Rebalance the reps carrying the most unfinished work.'],
    };
  }
  if (item.id.startsWith('stalled:')) {
    return {
      summary: sentence || 'This rep is assigned and has not opened a module yet.',
      facts: facts.slice(0, 3),
      learn: ['Confirm they can open the first module.', 'Send a short kickoff, not a long catch-up.'],
    };
  }
  if (item.id === 'module-bottleneck' || item.id === 'module-throughput') {
    return {
      value: metric ?? undefined,
      summary: sentence || 'Reps are assigned and have not started.',
      facts: facts.slice(0, 3),
      learn: ['Open the first module with them.', 'Check the enrollment is on the right course.'],
    };
  }
  if (item.id === 'low-score-cluster') {
    return {
      value: metric ?? undefined,
      summary: 'A cluster of recent scores is under 40.',
      facts,
      learn: ['Run one objection practice this week.', 'Review discovery on the calls that scored lowest.'],
    };
  }

  return {
    value: metric ?? undefined,
    summary: sentence || item.title,
    facts: facts.slice(0, 3),
    learn: ['Take the next step on this item, then come back to the rest of the list.'],
  };
}

/** Short attention list. The review opens in the side panel. */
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
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const count = items.length;
  const busy = count > 0;
  const totalPages = Math.max(1, Math.ceil(count / ATTENTION_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = items.slice((currentPage - 1) * ATTENTION_PAGE_SIZE, currentPage * ATTENTION_PAGE_SIZE);
  const selected = items.find((item) => item.id === selectedId) ?? null;
  const review = selected ? attentionReview(selected, dashboard) : null;

  return (
    <>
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
                'flex size-8 shrink-0 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--a)_14%,var(--s3))]',
                busy ? 'text-[color:var(--a)]' : 'text-[color:var(--g)]',
              )}
            >
              <Bell className="size-3.5 stroke-[2]" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <h3 className="text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                  {busy ? 'Needs attention' : 'Workspace status'}
                </h3>
                <span className={cn('text-sn-xs tabular-nums', busy ? 'text-[color:var(--a)]' : 'text-[color:var(--g)]')}>
                  {busy ? count : 'Clear'}
                </span>
              </div>
            </div>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 flex-col px-5 py-1">
          {!busy ? (
            <EmptyCaughtUp />
          ) : (
            <ul>
              {pageItems.map((item) => {
                const metric = attentionMetric(item);
                const active = item.id === selectedId;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={cn(
                        'flex w-full items-center gap-3 border-b border-[color:var(--line2)] py-3 text-left last:border-b-0',
                        active && 'bg-[color:color-mix(in_oklab,var(--a)_8%,transparent)]',
                      )}
                    >
                      <span
                        className="size-1.5 shrink-0 rounded-full bg-[color:var(--a)]"
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1 truncate text-sn-sm font-medium text-[color:var(--t1)]">
                        {item.title}
                      </span>
                      {metric ? (
                        <span className="shrink-0 text-sn-sm font-medium tabular-nums text-[color:var(--a)]">
                          {metric}
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {busy ? (
          <div className="shrink-0 border-t border-[color:var(--line)] px-4 py-3">
            <DataTablePagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={count}
              itemsPerPage={ATTENTION_PAGE_SIZE}
              onPageChange={setPage}
            />
          </div>
        ) : null}
      </motion.div>

      <InsightSidePanel
        open={Boolean(selected && review)}
        onClose={() => setSelectedId(null)}
        title={selected?.title ?? 'Attention'}
        value={review?.value}
        summary={review?.summary ?? ''}
        facts={review?.facts}
        learnTitle="What to do"
        learn={review?.learn}
        action={
          selected?.href
            ? { label: selected.ctaLabel, href: selected.href }
            : undefined
        }
      />
    </>
  );
}

function EmptyCaughtUp() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-2 py-10 text-center">
      <CheckCircle2 className="size-8 text-[color:var(--g)]" aria-hidden strokeWidth={1.5} />
      <p className="mt-3 text-sn-sm font-medium text-[color:var(--t1)]">All clear</p>
    </div>
  );
}
