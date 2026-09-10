'use client';

import {
  BadgeCheck,
  BookOpen,
  CalendarRange,
  Clock3,
  GraduationCap,
  Layers3,
  ReceiptText,
  Users,
} from 'lucide-react';
import { CardHeading } from '@/components/analytics/analyticsUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import { PeopleKpiRow } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { PR } from '@/features/owner-portfolio/people-readiness/peopleUi';
import {
  AllowanceMeter,
  CostBreakdownRow,
  CostNotice,
  CostStatCell,
} from '@/features/owner-portfolio/cost-analysis/costUi';
import {
  formatDate,
  formatMinutes,
  seatTone,
  toneColor,
  totalMeteredMinutes,
  usagePct,
  type CostAnalysisModel,
} from '@/features/owner-portfolio/cost-analysis/model';
import { cn } from '@/lib/utils';

export function PlanUsageTab({ model }: { model: CostAnalysisModel }) {
  const seatPct = usagePct(model.seats.used, model.seats.limit);
  const seatColor = toneColor(seatTone(seatPct));
  const metered = totalMeteredMinutes(model);
  const maxSlice = Math.max(
    model.practiceMinutes,
    model.callMinutes,
    model.learningMinutes,
    1,
  );

  return (
    <div className={PR.gapCards}>
      <PeopleKpiRow
        metrics={[
          {
            title: 'Metered minutes',
            value: formatMinutes(metered),
            caption: `${model.periodLabel}`,
            icon: Clock3,
            iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
          },
          {
            title: 'Seats used',
            value: `${model.seats.used}/${model.seats.limit}`,
            caption: `${model.seats.remaining} seats remaining on ${model.planLabel}`,
            icon: Users,
            iconShell:
              seatPct != null && seatPct >= 90
                ? WORKSPACE_KPI_ICON_SHELL.orange
                : WORKSPACE_KPI_ICON_SHELL.emerald,
            valueClassName: seatPct != null && seatPct >= 90 ? 'text-[color:var(--r)]' : undefined,
          },
          {
            title: 'Courses created',
            value: String(model.courses.used),
            caption: `${model.publishedCourses} published · ${model.draftCourses} draft`,
            icon: BookOpen,
            iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
          },
          {
            title: 'Practice sessions',
            value: String(model.trainingSessions),
            caption: `${model.avgSessionMinutes}m average length`,
            icon: GraduationCap,
            iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
          },
        ]}
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <PeoplePanel>
          <CardHeading
            icon={ReceiptText}
            iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
            title="Selected plan"
            subtitle="Subscription on file for this owner account"
          />

          <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className={cn('text-[34px] font-bold leading-none tracking-[-0.04em]', PR.text)}>
                {model.planLabel}
              </p>
              <p className={cn('mt-2 inline-flex items-center gap-1.5 text-[12.5px]', PR.dim)}>
                <BadgeCheck className="size-3.5 text-[color:var(--g)]" aria-hidden />
                {model.subscriptionStatus ?? 'No paid subscription'}
              </p>
            </div>
            <div className="text-right">
              <p className={cn('text-[11px] font-semibold uppercase tracking-[0.07em]', PR.faint)}>
                Assumed monthly cost
              </p>
              <p className={cn('mt-1 text-[24px] font-bold tabular-nums tracking-[-0.03em]', PR.text)}>
                {model.assumedMonthlyCost == null
                  ? 'Not configured'
                  : `$${model.assumedMonthlyCost.toLocaleString()}`}
              </p>
            </div>
          </div>

          <div
            className={cn(
              'mt-5 flex items-start gap-2.5 rounded-[10px] border px-3.5 py-2.5',
              PR.hairline,
              'bg-[color:var(--s4)]',
            )}
          >
            <CalendarRange className={cn('mt-0.5 size-4 shrink-0', PR.dim)} aria-hidden />
            <div>
              <p className={cn('text-[12.5px] font-semibold', PR.text)}>
                {formatDate(model.periodStart)} – {formatDate(model.periodEnd)}
              </p>
              <p className={cn('mt-0.5 text-[12px]', PR.faint)}>{model.periodLabel}</p>
            </div>
          </div>

          <div className="mt-5 space-y-4 border-t border-[color:var(--line2)] pt-5">
            <AllowanceMeter
              label="Team seats"
              usedLabel={`${model.seats.used} of ${model.seats.limit}`}
              pct={seatPct}
              color={seatColor}
              note={
                model.seats.workspaceCap
                  ? `${model.planLabel} allows ${model.seats.planLimit}; workspace size caps this branch at ${model.seats.workspaceCap}. ${model.seats.members} members + ${model.seats.pendingInvites} pending invites.`
                  : `${model.planLabel} allows ${model.seats.planLimit} seats. ${model.seats.members} members + ${model.seats.pendingInvites} pending invites.`
              }
            />
            <AllowanceMeter
              label="Voice minutes"
              usedLabel={formatMinutes(model.practiceMinutes)}
              pct={usagePct(model.minutes.used, model.minutes.limit)}
              color="var(--blue)"
              note="No minute allowance is defined in the plan contract, so remaining minutes cannot be calculated."
            />
            <AllowanceMeter
              label="Course allowance"
              usedLabel={`${model.courses.used} created`}
              pct={usagePct(model.courses.used, model.courses.limit)}
              color="var(--blue)"
              note="No course cap is defined in the plan contract, so courses left cannot be calculated."
            />
          </div>

          {!model.pricingConfigured ? (
            <div className="mt-4">
              <CostNotice>
                Stripe prices and the Training Hub minute/course allowances are still placeholders
                in configuration. Cost and remaining quota will populate here automatically once the
                commercial plan contract is set; everything else on this page is live usage.
              </CostNotice>
            </div>
          ) : null}
        </PeoplePanel>

        <div className="space-y-4">
          <PeoplePanel>
            <CardHeading
              icon={Clock3}
              iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
              title="Where the time goes"
              subtitle={`${formatMinutes(metered)} metered across practice, milestone calls, and in-module learning`}
            />
            <div className="mt-5 space-y-3.5">
              <CostBreakdownRow
                label="Practice calls"
                value={formatMinutes(model.practiceMinutes)}
                pct={(model.practiceMinutes / maxSlice) * 100}
                color="var(--blue)"
              />
              <CostBreakdownRow
                label="Milestone calls"
                value={formatMinutes(model.callMinutes)}
                pct={(model.callMinutes / maxSlice) * 100}
                color="var(--a)"
              />
              <CostBreakdownRow
                label="In-module time"
                value={formatMinutes(model.learningMinutes)}
                pct={(model.learningMinutes / maxSlice) * 100}
                color="var(--g)"
              />
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[color:var(--line2)] pt-4">
              <div>
                <p className={cn('text-[19px] font-bold tabular-nums', PR.text)}>
                  {model.voiceSessions}
                </p>
                <p className={cn('text-[12px]', PR.faint)}>Voice sessions</p>
              </div>
              <div>
                <p className={cn('text-[19px] font-bold tabular-nums', PR.text)}>
                  {model.textSessions}
                </p>
                <p className={cn('text-[12px]', PR.faint)}>Text sessions</p>
              </div>
            </div>
          </PeoplePanel>

          <PeoplePanel>
            <CardHeading
              icon={Layers3}
              iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
              title="Training Hub inventory"
              subtitle="What this branch has built and assigned"
            />
            <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <CostStatCell
                icon={BookOpen}
                label="Published"
                value={String(model.publishedCourses)}
                sub={`${model.draftCourses} draft`}
                accent="var(--g)"
              />
              <CostStatCell
                icon={Layers3}
                label="Modules"
                value={String(model.modulesCreated)}
                sub={`${model.modulesReady} ready`}
                accent="var(--blue)"
              />
              <CostStatCell
                icon={Users}
                label="Enrollments"
                value={String(model.enrollments)}
                sub={`${model.activeLearners} active`}
                accent="var(--a)"
              />
              <CostStatCell
                icon={GraduationCap}
                label="Assessments"
                value={String(model.quizAttempts + model.callAttempts)}
                sub={`${model.quizAttempts} quiz · ${model.callAttempts} call`}
                accent="var(--blue)"
              />
            </div>
          </PeoplePanel>
        </div>
      </div>
    </div>
  );
}
