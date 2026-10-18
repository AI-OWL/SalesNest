'use client';

import { type ReactNode } from 'react';
import { OwnerSideDrawer } from '@/features/owner-portfolio/overview/OwnerSideDrawer';
import { OWNER_EMPTY, ownerStatEmpty } from '@/features/owner-portfolio/ownerKpiDisplay';
import { shortOwnerCopy } from '@/features/owner-portfolio/ownerPanelShort';
import { cn } from '@/lib/utils';
import {
  readinessTone,
  type ManagerRankRow,
  type RampStoreRow,
  type RooftopRankRow,
  type SalesRepRankRow,
  type TrainingRoiRow,
  type UserRankRow,
} from './model';

export type LeaderboardSelection =
  | { kind: 'rooftop'; row: RooftopRankRow }
  | { kind: 'manager'; row: ManagerRankRow }
  | { kind: 'salesrep'; row: SalesRepRankRow }
  | { kind: 'user'; row: UserRankRow }
  | { kind: 'ramp'; row: RampStoreRow }
  | { kind: 'roi'; row: TrainingRoiRow }
  | {
      kind: 'skill-store';
      storeName: string;
      strongest: string | null;
      weakest: string | null;
      strongPass: number | null;
      weakPass: number | null;
    };

function StatPills({ stats }: { stats: { label: string; value: string }[] }) {
  const visible = stats.filter((s) => s.value && !ownerStatEmpty(s.value));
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
          'mt-1 text-4xl font-bold tabular-nums tracking-[-0.04em]',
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

function fmtPct(n: number | null | undefined): string {
  if (n == null) return OWNER_EMPTY;
  return `${Math.round(n)}%`;
}

function fmtNum(n: number | null | undefined, suffix = ''): string {
  if (n == null) return OWNER_EMPTY;
  return `${n}${suffix}`;
}

function readinessHeroTone(value: number | null): 'neutral' | 'good' | 'warn' | 'bad' {
  const t = readinessTone(value);
  if (t === 'green') return 'good';
  if (t === 'amber') return 'warn';
  if (t === 'red') return 'bad';
  return 'neutral';
}

function bandTone(band: SalesRepRankRow['band']): 'good' | 'warn' | 'bad' {
  if (band === 'green') return 'good';
  if (band === 'yellow') return 'warn';
  return 'bad';
}

function bandLabel(band: SalesRepRankRow['band']): string {
  if (band === 'green') return 'Ready';
  if (band === 'yellow') return 'Watch';
  return 'At risk';
}

function RooftopReport({ row }: { row: RooftopRankRow }) {
  const next =
    row.moduleCompletionPct >= 75 && (row.quizAvg == null || row.quizAvg >= 70)
      ? 'Use this store as a playbook source for lagging rooftops.'
      : row.moduleCompletionPct < 50
        ? 'Push module completion and manager check-ins before comparing sales.'
        : 'Compare skill gaps and ramp speed to the top-ranked store.';

  return (
    <div className="flex flex-col gap-5 pb-2">
      <Hero
        label="Readiness"
        value={row.readinessAvg != null ? String(row.readinessAvg) : OWNER_EMPTY}
        tone={readinessHeroTone(row.readinessAvg)}
      />
      <StatPills
        stats={[
          { label: 'Rank', value: `#${row.rank}` },
          { label: 'Modules', value: fmtPct(row.moduleCompletionPct) },
          { label: 'Quiz', value: fmtNum(row.quizAvg) },
          { label: 'Ramp', value: fmtNum(row.rampDays, 'd') },
          { label: 'Close', value: fmtPct(row.closeRate) },
          { label: 'Hires', value: String(row.activeHires) },
        ]}
      />
      {row.practiceHours != null && row.practiceHours > 0 ? (
        <p className="text-sn-xs text-[color:var(--t2)]">
          {row.practiceHours}h voice / roleplay logged for this rooftop.
        </p>
      ) : null}
      <NextLine>{next}</NextLine>
    </div>
  );
}

function ManagerReport({ row }: { row: ManagerRankRow }) {
  const response =
    row.responseHours == null
      ? OWNER_EMPTY
      : row.responseHours < 24
        ? `${Math.round(row.responseHours)}h`
        : `${Math.round(row.responseHours / 24)}d`;

  const next = row.disengaged
    ? 'Clear the oldest pending reviews and reset weekly coaching cadence.'
    : row.lagLabel
      ? `Address lag (${row.lagLabel}) and keep responses under 24h.`
      : 'Keep this review pace when hiring volume rises.';

  return (
    <div className="flex flex-col gap-5 pb-2">
      <Hero
        label="Engagement"
        value={row.engagementScore != null ? String(row.engagementScore) : OWNER_EMPTY}
        tone={row.disengaged ? 'bad' : 'good'}
      />
      <StatPills
        stats={[
          { label: 'Rank', value: `#${row.rank}` },
          { label: 'Pending', value: String(row.pendingReviews) },
          { label: 'Response', value: response },
          { label: 'Status', value: row.disengaged ? 'Needs attention' : 'On track' },
        ]}
      />
      <NextLine>{next}</NextLine>
    </div>
  );
}

function SalesRepReport({ row }: { row: SalesRepRankRow }) {
  const weak = row.weakSkills.slice(0, 2).join(', ');
  const next =
    row.band === 'red'
      ? 'Coach objections before solo floor time.'
      : row.weakSkills.length > 0
        ? `Drill: ${row.weakSkills[0]}.`
        : row.pinpointer || 'Keep weekly pinpointer check-ins.';

  return (
    <div className="flex flex-col gap-5 pb-2">
      <Hero
        label={bandLabel(row.band)}
        value={row.quizScore != null ? String(row.quizScore) : OWNER_EMPTY}
        tone={bandTone(row.band)}
      />
      <StatPills
        stats={[
          { label: 'Rank', value: `#${row.rank}` },
          { label: 'Tenure', value: `${row.tenureDays}d` },
          { label: 'Store', value: row.store },
        ]}
      />
      {weak ? (
        <p className="text-sn-sm text-[color:var(--t2)]">
          <span className="font-medium text-[color:var(--t1)]">Focus:</span> {weak}
        </p>
      ) : null}
      <NextLine>{next}</NextLine>
    </div>
  );
}

function UserReport({ row }: { row: UserRankRow }) {
  const roleLabel = row.role === 'salesrep' ? 'Sales rep' : row.role;
  return (
    <div className="flex flex-col gap-5 pb-2">
      <Hero label="Score" value={row.score != null ? String(row.score) : OWNER_EMPTY} tone="neutral" />
      <StatPills
        stats={[
          { label: 'Rank', value: `#${row.rank}` },
          { label: 'Role', value: roleLabel },
          { label: 'Store', value: row.store },
        ]}
      />
      {row.detail ? (
        <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">{row.detail}</p>
      ) : null}
      <NextLine>Open the matching Branches or People tab for full coaching history.</NextLine>
    </div>
  );
}

function RampReport({ row }: { row: RampStoreRow }) {
  const next =
    row.avgDaysToFloor == null
      ? 'Need more onboarding completions to estimate time-to-floor.'
      : row.avgDaysToFloor <= 45
        ? 'Clone this onboarding sequence to slower stores.'
        : `Target under 45 days. Currently about ${row.avgDaysToFloor}d.`;

  return (
    <div className="flex flex-col gap-5 pb-2">
      <Hero
        label="Avg days to floor"
        value={row.avgDaysToFloor != null ? String(row.avgDaysToFloor) : OWNER_EMPTY}
        tone={
          row.avgDaysToFloor != null && row.avgDaysToFloor > 45
            ? 'warn'
            : 'good'
        }
      />
      <StatPills
        stats={[
          { label: 'Hires', value: String(row.hireCount) },
          { label: 'On track', value: fmtPct(row.onTrackPct) },
          { label: 'Readiness', value: fmtNum(row.avgReadiness) },
        ]}
      />
      <NextLine>{next}</NextLine>
    </div>
  );
}

function RoiReport({ row }: { row: TrainingRoiRow }) {
  const next =
    row.closeRate == null
      ? 'Close rate not wired. Use training completion only for now.'
      : row.trainingCompletionPct >= 70 && row.closeRate < 15
        ? 'High training but low close. Coach objections, not more modules.'
        : 'Lift completion first, then re-check close rate after cert.';

  return (
    <div className="flex flex-col gap-5 pb-2">
      <Hero
        label="ROI index"
        value={row.roiIndex != null ? String(row.roiIndex) : OWNER_EMPTY}
        tone="neutral"
      />
      <StatPills
        stats={[
          { label: 'Training', value: fmtPct(row.trainingCompletionPct) },
          { label: 'Quiz', value: fmtNum(row.avgRepScore) },
          { label: 'Close', value: fmtPct(row.closeRate) },
        ]}
      />
      <NextLine>{next}</NextLine>
    </div>
  );
}

function SkillStoreReport({
  storeName,
  strongest,
  weakest,
  strongPass,
  weakPass,
}: {
  storeName: string;
  strongest: string | null;
  weakest: string | null;
  strongPass: number | null;
  weakPass: number | null;
}) {
  const next =
    strongest && weakest
      ? `Clone ${strongest} drills into ${weakest} for ${storeName}.`
      : `Need more objection attempts at ${storeName} to call strengths.`;

  return (
    <div className="flex flex-col gap-5 pb-2">
      <StatPills
        stats={[
          {
            label: 'Strong',
            value: strongest
              ? `${strongest}${strongPass != null ? ` ${Math.round(strongPass)}%` : ''}`
              : OWNER_EMPTY,
          },
          {
            label: 'Weak',
            value: weakest
              ? `${weakest}${weakPass != null ? ` ${Math.round(weakPass)}%` : ''}`
              : OWNER_EMPTY,
          },
        ]}
      />
      <NextLine>{next}</NextLine>
    </div>
  );
}

export function LeaderboardReportDrawer({
  selection,
  onClose,
}: {
  selection: LeaderboardSelection | null;
  onClose: () => void;
}) {
  const open = selection != null;
  let title = 'Details';
  let subtitle: string | undefined;
  let body: ReactNode = null;

  if (selection?.kind === 'rooftop') {
    title = selection.row.store;
    subtitle = [selection.row.brand, `Rank #${selection.row.rank}`].filter(Boolean).join(' · ');
    body = <RooftopReport row={selection.row} />;
  } else if (selection?.kind === 'manager') {
    title = selection.row.name;
    subtitle = `${selection.row.store} · Rank #${selection.row.rank}`;
    body = <ManagerReport row={selection.row} />;
  } else if (selection?.kind === 'salesrep') {
    title = selection.row.name;
    subtitle = [selection.row.store, selection.row.region].filter(Boolean).join(' · ');
    body = <SalesRepReport row={selection.row} />;
  } else if (selection?.kind === 'user') {
    title = selection.row.name;
    subtitle = `${selection.row.store} · Rank #${selection.row.rank}`;
    body = <UserReport row={selection.row} />;
  } else if (selection?.kind === 'ramp') {
    title = selection.row.store;
    subtitle = 'New hire ramp';
    body = <RampReport row={selection.row} />;
  } else if (selection?.kind === 'roi') {
    title = selection.row.store;
    subtitle = selection.row.brand || 'Training vs conversion';
    body = <RoiReport row={selection.row} />;
  } else if (selection?.kind === 'skill-store') {
    title = selection.storeName;
    subtitle = 'Objection strengths & gaps';
    body = (
      <SkillStoreReport
        storeName={selection.storeName}
        strongest={selection.strongest}
        weakest={selection.weakest}
        strongPass={selection.strongPass}
        weakPass={selection.weakPass}
      />
    );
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
