'use client';

import { type ReactNode } from 'react';
import type { CostCourseUsageApi, CostRepUsageApi } from '@/features/owner-portfolio/api';
import { OwnerSideDrawer } from '@/features/owner-portfolio/overview/OwnerSideDrawer';
import { OWNER_EMPTY, OWNER_KPI_ZERO_PCT, ownerStatEmpty } from '@/features/owner-portfolio/ownerKpiDisplay';
import { shortOwnerCopy } from '@/features/owner-portfolio/ownerPanelShort';
import { cn } from '@/lib/utils';
import {
  formatDate,
  formatMinutes,
  seatTone,
  usagePct,
  type CostAnalysisModel,
} from './model';

export type CostAnalysisSelection =
  | { kind: 'rep'; row: CostRepUsageApi }
  | { kind: 'course'; row: CostCourseUsageApi }
  | { kind: 'allowance'; allowanceId: 'seats' | 'minutes' | 'courses' };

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
          'mt-1 text-3xl font-bold tabular-nums tracking-[-0.03em]',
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

function pctTone(pct: number | null): 'neutral' | 'good' | 'warn' | 'bad' {
  const t = seatTone(pct);
  if (t === 'red') return 'bad';
  if (t === 'amber') return 'warn';
  return 'good';
}

function RepReport({ row }: { row: CostRepUsageApi }) {
  const next =
    row.minutes > 120
      ? 'Heavy usage. Check readiness band before adding more session time.'
      : 'Usage looks typical for this period.';

  return (
    <div className="flex flex-col gap-5 pb-2">
      <Hero label="Minutes" value={formatMinutes(row.minutes)} tone="neutral" />
      <StatPills
        stats={[
          { label: 'Sessions', value: String(row.sessions) },
          { label: 'Study', value: formatMinutes(row.learningMinutes) },
          { label: 'Enrollments', value: String(row.enrollments) },
          { label: 'Modules', value: String(row.modulesCompleted) },
        ]}
      />
      <NextLine>{next}</NextLine>
    </div>
  );
}

function CourseReport({ row }: { row: CostCourseUsageApi }) {
  const next =
    row.completionPct != null && row.completionPct < 40
      ? 'Retire, rewrite, or reassign. Completion is under 40%.'
      : row.status === 'draft'
        ? 'Publish when content is ready to avoid idle draft spend.'
        : 'Promote to reps with low module completion.';

  return (
    <div className="flex flex-col gap-5 pb-2">
      <Hero
        label="Completion"
        value={row.completionPct != null ? `${row.completionPct}%` : OWNER_KPI_ZERO_PCT}
        tone={
          row.completionPct != null && row.completionPct < 40
            ? 'warn'
            : 'neutral'
        }
      />
      <StatPills
        stats={[
          { label: 'Status', value: row.status },
          { label: 'Enrolled', value: String(row.enrollments) },
          { label: 'Completed', value: String(row.completions) },
          { label: 'Modules', value: String(row.modules) },
        ]}
      />
      {row.createdAt ? (
        <p className="text-sn-xs text-[color:var(--t2)]">Created {formatDate(row.createdAt)}</p>
      ) : null}
      <NextLine>{next}</NextLine>
    </div>
  );
}

function AllowanceReport({
  allowanceId,
  model,
}: {
  allowanceId: 'seats' | 'minutes' | 'courses';
  model: CostAnalysisModel;
}) {
  if (allowanceId === 'seats') {
    const pct = usagePct(model.seats.used, model.seats.limit);
    return (
      <div className="flex flex-col gap-5 pb-2">
        <Hero
          label="Seats used"
          value={`${model.seats.used}/${model.seats.limit}`}
          tone={pctTone(pct)}
        />
        <StatPills
          stats={[
            { label: 'Remaining', value: String(model.seats.remaining) },
            { label: 'Members', value: String(model.seats.members) },
            { label: 'Invites', value: String(model.seats.pendingInvites) },
          ]}
        />
        <NextLine>Revoke stale invites before the cap blocks a new hire.</NextLine>
      </div>
    );
  }
  if (allowanceId === 'minutes') {
    const pct = usagePct(model.minutes.used, model.minutes.limit);
    return (
      <div className="flex flex-col gap-5 pb-2">
        <Hero
          label="Voice minutes"
          value={formatMinutes(model.minutes.used)}
          tone={pct != null && pct >= 90 ? 'warn' : 'neutral'}
        />
        <StatPills
          stats={[
            {
              label: 'Remaining',
              value:
                model.minutes.remaining != null
                  ? formatMinutes(model.minutes.remaining)
                  : formatMinutes(0),
            },
            { label: 'Practice', value: formatMinutes(model.practiceMinutes) },
            { label: 'Calls', value: formatMinutes(model.callMinutes) },
          ]}
        />
        <NextLine>Prefer shorter drills if remaining minutes are low.</NextLine>
      </div>
    );
  }
  const pct = usagePct(model.courses.used, model.courses.limit);
  return (
    <div className="flex flex-col gap-5 pb-2">
      <Hero
        label="Courses"
        value={String(model.courses.used)}
        tone={pctTone(pct)}
      />
      <StatPills
        stats={[
          {
            label: 'Remaining',
            value:
              model.courses.remaining != null ? String(model.courses.remaining) : OWNER_EMPTY,
          },
          { label: 'Published', value: String(model.publishedCourses) },
          { label: 'Draft', value: String(model.draftCourses) },
        ]}
      />
      <NextLine>Archive unused courses to stay under the plan cap.</NextLine>
    </div>
  );
}

export function CostAnalysisReportDrawer({
  selection,
  model,
  onClose,
}: {
  selection: CostAnalysisSelection | null;
  model: CostAnalysisModel;
  onClose: () => void;
}) {
  const open = selection != null;
  let title = 'Details';
  let subtitle: string | undefined;
  let body: ReactNode = null;

  if (selection?.kind === 'rep') {
    title = selection.row.name;
    subtitle = `${model.branchName ?? 'Rooftop'} · rep usage`;
    body = <RepReport row={selection.row} />;
  } else if (selection?.kind === 'course') {
    title = selection.row.title;
    subtitle = selection.row.status;
    body = <CourseReport row={selection.row} />;
  } else if (selection?.kind === 'allowance') {
    const labels = { seats: 'Seats', minutes: 'Voice minutes', courses: 'Courses' };
    title = labels[selection.allowanceId];
    subtitle = model.planLabel;
    body = <AllowanceReport allowanceId={selection.allowanceId} model={model} />;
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
