'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, Bell, CheckCircle2, Coffee } from 'lucide-react';

import { Note, type TNoteType } from '@/components/ui/note';
import type { EnhancedDashboardData } from '@/features/hatch-admin/api';
import type { CommandCenterResponse, TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';
import { workspaceCopy } from '@/lib/branding/workspaceCopy';
import type { WorkspaceOnboardingPhase } from '@/lib/workspace/workspaceOnboardingCta';
import { cn } from '@/lib/utils';

/** Matches {@link CompanyDNACard} shell — workspace tokens from `tokens.css`. */
const shell =
  'rounded-[12px] border border-[color:var(--line)] bg-[color:var(--s2)] text-[color:var(--t1)] antialiased shadow-sm transition-[border-color] duration-150 ease-out [font-family:var(--font-inter),system-ui,sans-serif] hover:border-[color:var(--line2)]';
const muted = 'text-[color:var(--t2)]';

export type WorkspaceAttentionPanelProps = {
  cc: CommandCenterResponse;
  dashboard: EnhancedDashboardData;
  teamAnalytics: TeamAnalyticsLite;
  onboardingPhase?: WorkspaceOnboardingPhase;
  className?: string;
};

type AttentionTone = 'red' | 'amber';

type AttentionItem = {
  id: string;
  tone: AttentionTone;
  /** Visual severity mapped to {@link Note} type (error, warning, alert, cyan, violet, …). */
  noteType: TNoteType;
  title: string;
  /** Line body after optional amber highlight prefix */
  detail: string;
  /** Leading metric snippet (shown in amber, semibold)—e.g. cohort % or throughput */
  highlight?: string;
  href?: string;
  actionLabel: 'View' | 'Fix' | 'Review';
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
      noteType: 'warning',
      title: remaining === 1 ? 'One step until training begins' : `${remaining} steps until training begins`,
      detail: `Next: ${next.label}. Finish setup so reps can start practice.`,
      href: next.route,
      actionLabel: 'Fix',
    },
  ];
}

function buildAttentionItems(
  cc: CommandCenterResponse,
  dashboard: EnhancedDashboardData,
  teamAnalytics: TeamAnalyticsLite,
  onboardingPhase?: WorkspaceOnboardingPhase,
): AttentionItem[] {
  const out: AttentionItem[] = [];
  const push = (item: AttentionItem) => {
    if (out.length < ATTENTION_MAX) out.push(item);
  };

  for (const item of setupChecklistAttentionItems(dashboard)) {
    push(item);
  }

  const heatmap = teamAnalytics?.heatmap ?? [];
  const { trackedUsers, engagedUsers } = heatmapLearnerEngagement(teamAnalytics);
  const totalEnrolled = dashboard.team_stats.total_enrolled ?? 0;

  if (totalEnrolled === 0 && onboardingPhase && onboardingPhase !== 'active' && out.length < ATTENTION_MAX) {
    if (onboardingPhase === 'invite_team') {
      push({
        id: 'no-team',
        tone: 'amber',
        noteType: 'warning',
        title: 'No teammates yet',
        detail: 'Invite your team so workspace alerts and coaching priorities can start tracking.',
        href: '/team/invite',
        actionLabel: 'Fix',
      });
    } else if (onboardingPhase === 'create_course') {
      push({
        id: 'no-course',
        tone: 'amber',
        noteType: 'warning',
        title: 'Create a training course',
        detail: 'Your team is on the roster. Publish a course before assigning reps to practice.',
        href: '/library/create',
        actionLabel: 'Fix',
      });
    } else if (onboardingPhase === 'assign_course') {
      push({
        id: 'no-enrollment',
        tone: 'amber',
        noteType: 'warning',
        title: 'Assign a course to your team',
        detail: 'Reps have joined — assign a course from Library so practice sessions and scores appear here.',
        href: '/library?tab=courses',
        actionLabel: 'Fix',
      });
    }
  }

  if (!cc.company_dna_ready && !dashboard.setup_completed && out.length < ATTENTION_MAX) {
    push({
      id: 'company-dna',
      tone: 'red',
      noteType: 'alert',
      title: 'Finish your company profile',
      detail:
        'Add your product, buyers, and objections so SalesNest can build accurate courses and coaching.',
      href: '/companydna',
      actionLabel: 'Fix',
    });
  }

  if (dashboard.course_summary.module_count === 0 && out.length < ATTENTION_MAX) {
    push({
      id: 'no-modules',
      tone: 'amber',
      noteType: 'warning',
      title: 'No courses yet',
      detail: 'Create your first course, then assign reps to start tracking progress.',
      href: '/library/create',
      actionLabel: 'Fix',
    });
  }

  if (heatmap.length > 0 && engagedUsers === 0 && out.length < ATTENTION_MAX) {
    push({
      id: 'module-throughput',
      tone: 'red',
      noteType: 'error',
      title: 'Reps have not started modules',
      highlight:
        trackedUsers > 0
          ? `${trackedUsers} rep${trackedUsers === 1 ? '' : 's'} assigned · none started yet`
          : 'No reps in assigned courses',
      detail:
        trackedUsers > 0
          ? '—confirm enrollments and help them open the first module.'
          : '—assign a course so reps can start practice.',
      href: '/library',
      actionLabel: 'View',
    });
  }

  const trendDelta = completionTrendDelta(teamAnalytics);
  if (trendDelta != null && trendDelta <= -6 && out.length < ATTENTION_MAX) {
    push({
      id: 'completion-drop',
      tone: 'red',
      noteType: 'error',
      title: 'Completion trend is dropping',
      highlight: `${Math.abs(trendDelta)}% week over week`,
      detail: ' over the last two windows—review blockers and rebalance assigned workloads.',
      href: '/analytics',
      actionLabel: 'Review',
    });
  }

  const seriesPct = lastCompletionPct(teamAnalytics);
  const statsPct = Math.round(dashboard.team_stats?.avg_progress_percent ?? 0);
  const cohortPct = seriesPct !== null ? seriesPct : statsPct;
  if (cohortPct < 40 && out.length < ATTENTION_MAX) {
    push({
      id: 'course-completion',
      tone: 'amber',
      noteType: 'warning',
      title: 'Course completion',
      highlight: `Team average ${cohortPct}% complete`,
      detail: ' across modules — follow up with anyone under 40% for two weeks.',
      href: '/analytics',
      actionLabel: 'Review',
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
        noteType: 'error',
        title: `${rep.name} · no started modules`,
        detail: 'Assigned but not started—confirm assignment clarity and open the first module with the rep.',
        href: '/leaderboard',
        actionLabel: 'View',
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
      noteType: 'secondary',
      title: `Low start rate · ${bottleneck.title}`,
      highlight: `${Math.round(bottleneck.startRate * 100)}% started`,
      detail: ' of assigned learners—simplify module entry and manager kickoff expectations.',
      href: '/library',
      actionLabel: 'Review',
    });
  }

  const lowScoreCount = (teamAnalytics?.score_distribution ?? [])
    .filter((b) => b.label === '0-20' || b.label === '20-40')
    .reduce((sum, b) => sum + b.count, 0);
  if (lowScoreCount >= 3 && out.length < ATTENTION_MAX) {
    push({
      id: 'low-score-cluster',
      tone: 'amber',
      noteType: 'warning',
      title: 'Low-score cluster detected',
      highlight: `${lowScoreCount} reps`,
      detail: ' are scoring below 40—run focused objection and discovery calibration this week.',
      href: '/analytics',
      actionLabel: 'Review',
    });
  }

  return out;
}

const rowMotion = {
  initial: { opacity: 0, y: 4 },
  animate: { opacity: 1, y: 0 },
};

/** Dense manager queue — workspace tokens + Note `variant="workspace"`. */
export function WorkspaceAttentionPanel({
  cc,
  dashboard,
  teamAnalytics,
  onboardingPhase,
  className,
}: WorkspaceAttentionPanelProps) {
  const items = useMemo(
    () => buildAttentionItems(cc, dashboard, teamAnalytics, onboardingPhase),
    [cc, dashboard, teamAnalytics, onboardingPhase],
  );
  const count = items.length;
  const busy = count > 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className={cn('mx-auto flex min-h-0 w-full max-w-[600px] min-w-0 flex-1 flex-col overflow-hidden', shell, className)}
    >
      <header className="shrink-0 border-b border-[color:var(--line)] px-5 py-4">
        <div className="flex flex-wrap items-start gap-3">
          <span
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)]',
              busy ? 'text-[color:var(--r)]' : 'text-[color:var(--g)]',
            )}
          >
            <Bell className="size-4 stroke-[2]" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                {busy ? 'Needs attention' : 'Workspace status'}
              </h3>
              {busy ? (
                <span className="rounded-full bg-[color:var(--r)] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[color:var(--color-primary-text)] shadow-sm">
                  {count} items need attention
                </span>
              ) : (
                <span className="rounded-full border border-[color:var(--gb)] bg-[color:var(--gt)] px-2.5 py-0.5 text-[11px] font-semibold text-[color:var(--g)]">
                  Team status: Healthy
                </span>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-5 pb-3 pt-2.5">
        {!busy ? (
          <EmptyCaughtUp />
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div
              className="scrollbar-thin max-h-[min(460px,54vh)] min-h-[200px] flex-1 overflow-x-hidden overflow-y-auto pr-1 [scrollbar-color:var(--line2)_var(--s1)]"
              role="region"
              aria-label="Attention items scrollable list"
            >
              <ul className="flex flex-col gap-2 pb-1">
                {items.map((item, i) => (
                  <motion.li
                    key={item.id}
                    className="list-none p-0"
                    {...rowMotion}
                    transition={{ duration: 0.16, delay: Math.min(i * 0.02, 0.28) }}
                  >
                    <AttentionNoteRow item={item} />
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

      <div className="flex shrink-0 flex-col gap-3 border-t border-[color:var(--line)] px-5 py-4 sm:flex-row sm:items-end sm:justify-between">
        <p className={cn('m-0 max-w-none text-[11px] leading-snug sm:max-w-[21rem]', muted)}>
          {workspaceCopy.attentionFooter}
        </p>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <Link
            href="/leaderboard"
            className={cn(
              'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-[13px] font-semibold transition-colors outline-none',
              busy
                ? 'bg-[color:var(--r)] text-[color:var(--color-primary-text)] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-[color:var(--r)]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s2)]'
                : 'border border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t1)] hover:bg-[color:var(--s4)] focus-visible:ring-2 focus-visible:ring-[color:var(--gb)]/40 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s2)]',
            )}
          >
            Review roster
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
          <Link
            href="/analytics"
            className={cn(
              'text-[12px] font-medium underline-offset-4 hover:text-[color:var(--blue)] hover:underline sm:pr-1',
              muted,
            )}
          >
            View full history
          </Link>
        </div>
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

function AttentionNoteRow({ item }: { item: AttentionItem }) {
  const actionBadge = (
    <span
      className={cn(
        'inline-flex min-h-[28px] items-center rounded-md border px-2.5 py-1 text-[11px] font-semibold tabular-nums',
        item.tone === 'red'
          ? 'border-[color:rgba(255,69,58,0.35)] bg-[color:var(--rt)] text-[color:var(--t1)]'
          : 'border-[color:var(--ab)] bg-[color:var(--at)] text-[color:var(--t1)]',
      )}
    >
      {item.actionLabel}
    </span>
  );

  const noteBody = (
    <Note
      type={item.noteType}
      variant="workspace"
      fill
      size="medium"
      label={false}
      className={cn(
        'w-full rounded-[10px] border-[color:var(--line2)] hover:border-[color:var(--line2)]',
        item.href &&
          'cursor-pointer transition-[background-color,border-color,filter] duration-150 ease-out hover:bg-[color:var(--s4)]/40 active:brightness-95',
      )}
      action={item.href ? actionBadge : <span className={cn('text-[11px] font-semibold', muted)}>{item.actionLabel}</span>}
    >
      <>
        <span className="block text-[13px] font-semibold leading-snug text-[color:var(--t1)]">{item.title}</span>
        <span className="mt-1 block text-[12px] leading-snug text-[color:var(--t2)]">
          {item.highlight ? (
            <>
              <span className="text-accent-ws font-semibold tabular-nums">{item.highlight}</span>
              {item.detail}
            </>
          ) : (
            item.detail
          )}
        </span>
      </>
    </Note>
  );

  if (!item.href) return noteBody;

  return (
    <Link
      href={item.href}
      className={cn(
        'group block min-w-0 rounded-[10px] outline-none',
        item.tone === 'red'
          ? 'focus-visible:ring-2 focus-visible:ring-[color:var(--r)]/45 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s2)]'
          : 'focus-visible:ring-2 focus-visible:ring-[color:var(--a)]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s2)]',
      )}
    >
      {noteBody}
    </Link>
  );
}
