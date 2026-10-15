'use client';

import { type ReactNode } from 'react';
import { OwnerSideDrawer } from '@/features/owner-portfolio/overview/OwnerSideDrawer';
import { shortOwnerCopy } from '@/features/owner-portfolio/ownerPanelShort';
import { cn } from '@/lib/utils';
import type {
  FlaggedRepRow,
  InterventionRow,
  ManagerEngagementRow,
} from './model';

export type CoachingActionSelection =
  | { kind: 'flagged'; row: FlaggedRepRow }
  | { kind: 'manager'; row: ManagerEngagementRow }
  | { kind: 'intervention'; row: InterventionRow };

function StatPills({ stats }: { stats: { label: string; value: string }[] }) {
  const visible = stats.filter((s) => s.value && s.value !== '—');
  if (visible.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {visible.map((s) => (
        <div
          key={s.label}
          className="rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)]/80 px-3 py-1.5"
        >
          <span className="text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
            {s.label}
          </span>
          <span className="ml-1.5 text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">
            {s.value}
          </span>
        </div>
      ))}
    </div>
  );
}

function NextLine({ children }: { children: string }) {
  const text = shortOwnerCopy(children, 140);
  if (!text) return null;
  return (
    <div className="rounded-[12px] border border-[color:var(--line2)]/90 bg-[color:var(--s1)]/40 px-3 py-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
        Do this next
      </p>
      <p className="mt-1 text-sn-sm leading-snug text-[color:var(--t1)]">{text}</p>
    </div>
  );
}

function Hero({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  tone?: 'neutral' | 'good' | 'warn' | 'bad';
}) {
  return (
    <div
      className={cn(
        'rounded-[14px] border border-[color:var(--line2)] px-4 py-4',
        'bg-gradient-to-br from-[color:var(--s2)]/70 via-[color:var(--s1)]/40 to-transparent',
      )}
    >
      <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
        {label}
      </p>
      <p
        className={cn(
          'mt-1 text-3xl font-bold tracking-[-0.03em]',
          tone === 'bad' && 'text-[color:var(--r)]',
          tone === 'warn' && 'text-[color:var(--a)]',
          tone === 'good' && 'text-[color:var(--g)]',
          tone === 'neutral' && 'text-[color:var(--t1)]',
        )}
      >
        {value}
      </p>
    </div>
  );
}

function urgencyTone(u: FlaggedRepRow['urgency']): 'bad' | 'warn' | 'neutral' {
  if (u === 'critical') return 'bad';
  if (u === 'high') return 'warn';
  return 'neutral';
}

function urgencyLabel(u: FlaggedRepRow['urgency']): string {
  if (u === 'critical') return 'Critical';
  if (u === 'high') return 'High';
  return 'Medium';
}

function formatResponse(h: number | null): string {
  if (h == null) return '—';
  if (h < 24) return `${Math.round(h)}h`;
  return `${Math.round(h / 24)}d`;
}

function FlaggedReport({ row }: { row: FlaggedRepRow }) {
  const next = row.assigned
    ? 'Manager was notified — confirm follow-up in the next quiz window.'
    : row.suggestedManager
      ? `Assign to ${row.suggestedManager} using the row action.`
      : 'Assign to the store manager from the table action.';

  return (
    <div className="flex flex-col gap-5 pb-2">
      <Hero
        label="Urgency"
        value={urgencyLabel(row.urgency)}
        tone={urgencyTone(row.urgency)}
      />
      <StatPills
        stats={[
          { label: 'Store', value: row.store },
          { label: 'Due', value: row.dueDate ?? '—' },
          { label: 'Quiz', value: row.quizScore != null ? String(row.quizScore) : '—' },
          { label: 'Status', value: row.assigned ? 'Assigned' : 'Open' },
        ]}
      />
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
          Issue
        </p>
        <p className="mt-1 text-sn-sm leading-relaxed text-[color:var(--t1)]">{row.issue}</p>
      </div>
      {row.coachingPlan ? (
        <p className="text-sn-sm text-[color:var(--t2)] line-clamp-4">{row.coachingPlan}</p>
      ) : null}
      <NextLine>{next}</NextLine>
    </div>
  );
}

function ManagerReport({ row }: { row: ManagerEngagementRow }) {
  const next = row.disengaged
    ? 'Clear the oldest pending reviews and reset weekly coaching cadence.'
    : row.lagLabel
      ? `Address lag: ${row.lagLabel}.`
      : 'Keep response time under 24h when hiring volume rises.';

  return (
    <div className="flex flex-col gap-5 pb-2">
      <Hero
        label="Engagement"
        value={row.engagementScore != null ? String(row.engagementScore) : '—'}
        tone={row.disengaged ? 'warn' : 'good'}
      />
      <StatPills
        stats={[
          { label: 'Pending', value: String(row.pendingReviews) },
          { label: 'Response', value: formatResponse(row.responseHours) },
          { label: 'Logins/wk', value: row.loginFrequencyPerWeek != null ? String(row.loginFrequencyPerWeek) : '—' },
          { label: 'Flag', value: row.disengaged ? 'Needs attention' : 'On track' },
        ]}
      />
      {row.frictionSignalType ? (
        <p className="text-sn-sm text-[color:var(--t2)]">{row.frictionSignalType}</p>
      ) : null}
      <NextLine>{next}</NextLine>
    </div>
  );
}

function InterventionReport({ row }: { row: InterventionRow }) {
  const next = row.scheduled
    ? 'Managers were notified — confirm on Action Items.'
    : 'Use Schedule on the card to queue this for managers.';

  return (
    <div className="flex flex-col gap-5 pb-2">
      <Hero
        label="Flagged learners"
        value={String(row.flaggedCount)}
        tone={row.flaggedCount >= 5 ? 'warn' : 'neutral'}
      />
      <StatPills
        stats={[
          { label: 'Category', value: row.category },
          {
            label: 'Roster',
            value: row.totalReps != null ? `${row.flaggedCount}/${row.totalReps}` : '—',
          },
          { label: 'Effort', value: row.effortHours != null ? `${row.effortHours}h` : '—' },
          { label: 'Status', value: row.scheduled ? 'Scheduled' : 'Open' },
        ]}
      />
      <p className="text-sn-sm leading-relaxed text-[color:var(--t1)]">{row.recommendation}</p>
      {row.impactLabel ? (
        <p className="text-sn-xs text-[color:var(--t2)]">Impact: {row.impactLabel}</p>
      ) : null}
      <NextLine>{next}</NextLine>
    </div>
  );
}

export function CoachingActionReportDrawer({
  selection,
  onClose,
}: {
  selection: CoachingActionSelection | null;
  onClose: () => void;
}) {
  const open = selection != null;
  let title = 'Details';
  let subtitle: string | undefined;
  let body: ReactNode = null;

  if (selection?.kind === 'flagged') {
    title = selection.row.name;
    subtitle = `${selection.row.store} · LMS flag`;
    body = <FlaggedReport row={selection.row} />;
  } else if (selection?.kind === 'manager') {
    title = selection.row.manager;
    subtitle = selection.row.store;
    body = <ManagerReport row={selection.row} />;
  } else if (selection?.kind === 'intervention') {
    title = selection.row.store;
    subtitle = selection.row.category;
    body = <InterventionReport row={selection.row} />;
  }

  return (
    <OwnerSideDrawer
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      widthClassName="max-w-md"
    >
      {body}
    </OwnerSideDrawer>
  );
}
