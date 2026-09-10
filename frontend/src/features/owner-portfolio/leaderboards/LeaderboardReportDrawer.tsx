'use client';

import { type ReactNode } from 'react';
import {
  Building2,
  Clock3,
  GraduationCap,
  Target,
  TrendingUp,
  UserCog,
  Users,
} from 'lucide-react';
import { ToneChip } from '@/components/analytics/analyticsUi';
import { OwnerSideDrawer } from '@/features/owner-portfolio/overview/OwnerSideDrawer';
import { cn } from '@/lib/utils';
import {
  formatMoneyShort,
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
  | { kind: 'skill-store'; storeName: string; strongest: string | null; weakest: string | null; strongPass: number | null; weakPass: number | null };

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5">
      <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
        {label}
      </p>
      <p className="mt-1 text-[18px] font-semibold tabular-nums tracking-[-0.02em] text-[color:var(--t1)]">
        {value}
      </p>
      {hint ? <p className="mt-0.5 text-[11px] text-[color:var(--t3)]">{hint}</p> : null}
    </div>
  );
}

function Section({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: typeof Users;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2.5">
      <h3 className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t3)]">
        <Icon className="size-3.5" aria-hidden />
        {title}
      </h3>
      {children}
    </section>
  );
}

function fmtPct(n: number | null | undefined): string {
  if (n == null) return '—';
  return `${Math.round(n)}%`;
}

function fmtNum(n: number | null | undefined, suffix = ''): string {
  if (n == null) return '—';
  return `${n}${suffix}`;
}

function RooftopReport({ row }: { row: RooftopRankRow }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[13px] text-[color:var(--t2)]">{row.brand}</p>
          <p className="mt-1 text-[12px] text-[color:var(--t3)]">Rank #{row.rank} · {row.risk}</p>
        </div>
        <div className="text-right">
          <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
            Readiness
          </p>
          <p
            className={cn(
              'text-[28px] font-semibold tabular-nums tracking-[-0.03em]',
              readinessTone(row.readinessAvg) === 'red'
                ? 'text-[color:var(--r)]'
                : 'text-[color:var(--t1)]',
            )}
          >
            {row.readinessAvg ?? '—'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Stat label="Training completion" value={fmtPct(row.moduleCompletionPct)} />
        <Stat label="Avg rep score" value={fmtNum(row.quizAvg)} hint="Quiz average" />
        <Stat
          label="Practice hours"
          value={fmtNum(row.practiceHours, 'h')}
          hint="Voice / roleplay time when tracked"
        />
        <Stat label="Ramp days" value={fmtNum(row.rampDays, 'd')} />
        <Stat label="Close rate" value={fmtPct(row.closeRate)} />
        <Stat label="Active hires" value={String(row.activeHires)} />
      </div>

      <Section title="What this means" icon={TrendingUp}>
        <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
          {row.moduleCompletionPct >= 75 && (row.quizAvg == null || row.quizAvg >= 70)
            ? `${row.store} is among the stronger rooftops on training completion and scores. Use it as a playbook source for lagging stores.`
            : row.moduleCompletionPct < 50
              ? `${row.store} is behind on training completion. Prioritize module adoption and manager check-ins before comparing sales outcomes.`
              : `${row.store} is mid-pack. Compare skill gaps and ramp speed against top-ranked rooftops to find the fastest lift.`}
        </p>
      </Section>
    </div>
  );
}

function ManagerReport({ row }: { row: ManagerRankRow }) {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-[13px] text-[color:var(--t2)]">{row.store}</p>
        <p className="mt-1 text-[12px] text-[color:var(--t3)]">Rank #{row.rank}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Pending reviews" value={String(row.pendingReviews)} />
        <Stat
          label="Response time"
          value={
            row.responseHours == null
              ? '—'
              : row.responseHours < 24
                ? `${Math.round(row.responseHours)}h`
                : `${Math.round(row.responseHours / 24)}d`
          }
        />
        <Stat label="Engagement" value={fmtNum(row.engagementScore)} />
        <Stat label="Status" value={row.disengaged ? 'Needs attention' : 'On track'} />
      </div>
      <Section title="Coaching signal" icon={UserCog}>
        <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
          {row.disengaged
            ? `${row.name} shows lag or bottleneck friction. Clear the oldest pending reviews and confirm weekly coaching cadence.`
            : row.lagLabel
              ? `Current lag: ${row.lagLabel}. Keep response time under 24h so new-hire ramp does not stall.`
              : `${row.name} is keeping reviews moving. Protect this cadence when hiring volume rises.`}
        </p>
      </Section>
    </div>
  );
}

function SalesRepReport({ row }: { row: SalesRepRankRow }) {
  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[13px] text-[color:var(--t2)]">
            {row.store}
            {row.region ? ` · ${row.region}` : ''}
          </p>
          <p className="mt-1 text-[12px] text-[color:var(--t3)]">Rank #{row.rank}</p>
        </div>
        <ToneChip
          tone={row.band === 'green' ? 'green' : row.band === 'yellow' ? 'amber' : 'red'}
        >
          {row.band}
        </ToneChip>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Quiz score" value={fmtNum(row.quizScore)} />
        <Stat label="Program tenure" value={`${row.tenureDays}d`} />
      </div>
      <Section title="Skill focus" icon={Target}>
        {row.weakSkills.length === 0 ? (
          <p className="text-[13px] text-[color:var(--t2)]">No weak objection categories flagged.</p>
        ) : (
          <ul className="space-y-1.5">
            {row.weakSkills.map((s) => (
              <li
                key={s}
                className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-[13px] text-[color:var(--t1)]"
              >
                {s}
              </li>
            ))}
          </ul>
        )}
      </Section>
      {row.pinpointer ? (
        <Section title="Pinpointer" icon={GraduationCap}>
          <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">{row.pinpointer}</p>
        </Section>
      ) : null}
    </div>
  );
}

function UserReport({ row }: { row: UserRankRow }) {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-[13px] capitalize text-[color:var(--t2)]">
          {row.role === 'salesrep' ? 'Sales rep' : row.role} · {row.store}
        </p>
        <p className="mt-1 text-[12px] text-[color:var(--t3)]">Rank #{row.rank}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Performance score" value={fmtNum(row.score)} />
        <Stat label="Role" value={row.role === 'salesrep' ? 'Sales rep' : row.role} />
      </div>
      <Section title="Summary" icon={Users}>
        <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">{row.detail}</p>
      </Section>
    </div>
  );
}

function RampReport({ row }: { row: RampStoreRow }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-2">
        <Stat label="New hires" value={String(row.hireCount)} />
        <Stat label="Avg days to floor" value={fmtNum(row.avgDaysToFloor, 'd')} />
        <Stat label="Median days" value={fmtNum(row.medianDaysToFloor, 'd')} />
        <Stat label="On-track" value={fmtPct(row.onTrackPct)} />
        <Stat label="Avg readiness" value={fmtNum(row.avgReadiness)} />
      </div>
      <Section title="Time-to-floor" icon={Clock3}>
        <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
          {row.avgDaysToFloor == null
            ? 'Not enough onboarding completions to estimate time-to-floor yet.'
            : row.avgDaysToFloor <= 45
              ? `${row.store} gets new hires floor-ready faster than a 45-day benchmark. Clone their onboarding sequence.`
              : `${row.store} takes about ${row.avgDaysToFloor} days to hit benchmark. Shorten modules that stall and add manager checkpoints in week 2.`}
        </p>
      </Section>
    </div>
  );
}

function RoiReport({ row }: { row: TrainingRoiRow }) {
  return (
    <div className="space-y-6">
      <p className="text-[13px] text-[color:var(--t2)]">{row.brand}</p>
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Training completion" value={fmtPct(row.trainingCompletionPct)} />
        <Stat label="Avg rep score" value={fmtNum(row.avgRepScore)} />
        <Stat label="Close rate" value={fmtPct(row.closeRate)} />
        <Stat
          label="GP / vehicle"
          value={row.grossProfitPerVehicle == null ? '—' : formatMoneyShort(row.grossProfitPerVehicle)}
          hint="Needs CRM feed"
        />
        <Stat
          label="Showroom appts"
          value={fmtNum(row.showroomAppointments)}
          hint="Needs CRM feed"
        />
        <Stat label="ROI index" value={fmtNum(row.roiIndex)} hint="Completion × close composite" />
      </div>
      <Section title="Training vs conversion" icon={TrendingUp}>
        <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
          {row.closeRate == null
            ? 'Close-rate CRM metrics are not wired for this store yet. Training completion is shown from LMS only.'
            : row.trainingCompletionPct >= 70 && row.closeRate >= 20
              ? 'High training completion lines up with solid close rate — a positive ROI signal.'
              : row.trainingCompletionPct >= 70 && row.closeRate < 15
                ? 'Training completion is high but close rate lags — dig into objection skill gaps and floor coaching, not more modules.'
                : 'Lift training completion first, then re-check close rate once the cohort is certified.'}
        </p>
      </Section>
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
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Stat
          label="Excels at"
          value={strongest ?? '—'}
          hint={strongPass == null ? undefined : `${Math.round(strongPass)}% pass`}
        />
        <Stat
          label="Struggles with"
          value={weakest ?? '—'}
          hint={weakPass == null ? undefined : `${Math.round(weakPass)}% pass`}
        />
      </div>
      <Section title="Skill gap" icon={Target}>
        <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
          {strongest && weakest
            ? `${storeName} is strong on ${strongest} but weak on ${weakest}. Clone the strong module pattern into the weak category, then assign roleplay drills to the bottom quartile.`
            : `Not enough objection attempts yet at ${storeName} to call a clear strength/weakness pair.`}
        </p>
      </Section>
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
  let title = 'Performance report';
  let subtitle: string | undefined;
  let body: ReactNode = null;
  let Icon = Building2;

  if (selection?.kind === 'rooftop') {
    title = selection.row.store;
    subtitle = 'Rooftop performance report';
    body = <RooftopReport row={selection.row} />;
    Icon = Building2;
  } else if (selection?.kind === 'manager') {
    title = selection.row.name;
    subtitle = 'Manager performance report';
    body = <ManagerReport row={selection.row} />;
    Icon = UserCog;
  } else if (selection?.kind === 'salesrep') {
    title = selection.row.name;
    subtitle = 'Sales rep performance report';
    body = <SalesRepReport row={selection.row} />;
    Icon = Users;
  } else if (selection?.kind === 'user') {
    title = selection.row.name;
    subtitle = 'User performance report';
    body = <UserReport row={selection.row} />;
    Icon = Users;
  } else if (selection?.kind === 'ramp') {
    title = selection.row.store;
    subtitle = 'Ramp-up / time-to-floor report';
    body = <RampReport row={selection.row} />;
    Icon = Clock3;
  } else if (selection?.kind === 'roi') {
    title = selection.row.store;
    subtitle = 'Training ROI vs sales conversion';
    body = <RoiReport row={selection.row} />;
    Icon = TrendingUp;
  } else if (selection?.kind === 'skill-store') {
    title = selection.storeName;
    subtitle = 'Skill gaps across the group';
    body = (
      <SkillStoreReport
        storeName={selection.storeName}
        strongest={selection.strongest}
        weakest={selection.weakest}
        strongPass={selection.strongPass}
        weakPass={selection.weakPass}
      />
    );
    Icon = Target;
  }

  return (
    <OwnerSideDrawer
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      widthClassName="max-w-2xl"
    >
      <div className="mb-4 inline-flex items-center gap-2 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
        <Icon className="size-3.5" aria-hidden />
        Full report
      </div>
      {body}
    </OwnerSideDrawer>
  );
}
