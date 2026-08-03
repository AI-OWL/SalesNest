'use client';

import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import {
  ArrowRight,
  BarChart2,
  CheckCircle2,
  GraduationCap,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import { WorkspaceOnboardingEmptyActions } from '@/components/workspace/WorkspaceOnboardingEmptyActions';
import { workspaceCopy } from '@/lib/branding/workspaceCopy';
import {
  onboardingAssignCtaPhase,
  workspaceEmptyStateCopy,
  type WorkspaceOnboardingPhase,
} from '@/lib/workspace/workspaceOnboardingCta';
import { cn } from '@/lib/utils';
import { humanizeDisplayText } from '@/lib/copy/humanize';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';

const WORKSPACE_CTA_CLASS =
  '[&_a]:inline-flex [&_a]:items-center [&_a]:justify-center [&_a]:gap-2 [&_a]:rounded-xl [&_a]:px-5 [&_a]:py-3 [&_a]:text-[14px]';

const GET_STARTED_BANNER = cn(
  'rounded-2xl border border-[color:var(--bb)] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s2))]',
  'px-6 py-6 sm:px-8 sm:py-7',
);

function whyEmptyMessage(
  hasTeam: boolean,
  moduleCount: number,
  totalEnrolled: number,
  variant: 'overview' | 'skills',
): string {
  if (!hasTeam) {
    return humanizeDisplayText(
      "You haven't added any teammates yet. Analytics appear once reps join your workspace and start practicing.",
    );
  }
  if (totalEnrolled === 0) {
    return humanizeDisplayText(
      moduleCount > 0
        ? 'Your team is here, but no one is enrolled on a course yet. Assign a course to start tracking progress.'
        : 'Your team is here, but no course is assigned yet. Create or assign one so reps can practice.',
    );
  }
  return humanizeDisplayText(
    variant === 'skills'
      ? "You're almost there , skill charts fill in after reps complete their first scored session, usually within 24 hours."
      : "You're almost there , metrics appear after reps complete their first practice session, usually within 24 hours.",
  );
}

type SetupStepStatus = 'done' | 'current' | 'pending';

type SetupStep = {
  id: string;
  title: string;
  detail: string;
  href: string;
  linkLabel: string;
  status: SetupStepStatus;
};

function resolveSetupSteps(
  hasTeam: boolean,
  moduleCount: number,
  totalEnrolled = 0,
): SetupStep[] {
  const hasCourse = moduleCount > 0;
  const hasEnrollment = totalEnrolled > 0;

  const inviteStatus: SetupStepStatus = hasTeam ? 'done' : 'current';
  let courseStatus: SetupStepStatus = 'pending';
  let practiceStatus: SetupStepStatus = 'pending';

  if (!hasTeam) {
    courseStatus = 'pending';
  } else if (hasEnrollment) {
    courseStatus = 'done';
    practiceStatus = 'current';
  } else {
    courseStatus = 'current';
  }

  return [
    {
      id: 'invite',
      title: 'Invite your team',
      detail: 'Add reps and managers so they can join your workspace and appear in analytics.',
      href: '/team/invite',
      linkLabel: 'Invite team',
      status: inviteStatus,
    },
    {
      id: 'course',
      title: hasCourse ? 'Assign a course' : 'Create and assign a course',
      detail: 'Build from Company DNA or pick from the Library, then enroll reps on a course.',
      href: hasCourse ? '/library?tab=courses' : '/library/create?cohort=new_hire&from=analytics',
      linkLabel: hasCourse ? 'Assign course' : 'Create course',
      status: courseStatus,
    },
    {
      id: 'practice',
      title: 'Reps complete a practice session',
      detail: 'Scores and progress appear within 24 hours of the first completed session.',
      href: '/team',
      linkLabel: 'View team',
      status: practiceStatus,
    },
  ];
}

function SetupStepIndicator({
  step,
  index,
}: {
  step: SetupStep;
  index: number;
}) {
  return (
    <div
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-full border',
        step.status === 'done' &&
          'border-[color:color-mix(in_oklab,var(--g)_35%,var(--line2))] bg-[color:color-mix(in_oklab,var(--g)_10%,var(--s3))]',
        step.status === 'current' &&
          'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s3))]',
        step.status === 'pending' &&
          'border-[color:var(--line2)] bg-[color:var(--s3)]',
      )}
    >
      {step.status === 'done' ? (
        <CheckCircle2 className="size-4 text-[color:var(--g)]" aria-hidden />
      ) : (
        <span
          className={cn(
            'text-[12px] font-semibold',
            step.status === 'current' ? 'text-[color:var(--blue)]' : 'text-[color:var(--t3)]',
          )}
        >
          {index + 1}
        </span>
      )}
    </div>
  );
}

function SetupChecklist({
  hasTeam,
  moduleCount,
  totalEnrolled,
}: {
  hasTeam: boolean;
  moduleCount: number;
  totalEnrolled: number;
}) {
  const steps = resolveSetupSteps(hasTeam, moduleCount, totalEnrolled);
  const doneCount = steps.filter((s) => s.status === 'done').length;
  const allDone = doneCount === steps.length;
  const progressLabel = allDone
    ? 'All set'
    : `Step ${doneCount + 1} of ${steps.length}`;

  return (
    <section aria-label="Setup checklist" className="min-w-0">
      <div className="mb-3">
        <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
          Before data appears
        </p>
        <h3 className="mt-0.5 text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-base">
          Setup checklist
        </h3>
        <p className="mt-2 max-w-[min(100%,64ch)] text-[12px] leading-relaxed text-[color:var(--t2)]">
          Complete these steps in order. Each link takes you to the right place in the product.
        </p>
      </div>

      <div className="overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)]">
        <div className="flex items-center justify-between gap-3 border-b border-[color:var(--line2)] px-4 py-3 sm:px-5">
          <p className="text-[13px] font-semibold text-[color:var(--t1)]">Your progress</p>
          <span
            className={cn(
              'shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
              allDone
                ? 'bg-[color:color-mix(in_oklab,var(--g)_12%,var(--s2))] text-[color:var(--g)]'
                : 'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[color:var(--blue)]',
            )}
          >
            {progressLabel}
          </span>
        </div>

        <ol className="divide-y divide-[color:var(--line2)]">
          {steps.map((step, index) => (
            <li key={step.id} className="flex items-start gap-3 px-4 py-4 sm:px-5">
              <SetupStepIndicator step={step} index={index} />
              <div className="min-w-0 flex-1 pt-0.5">
                <p
                  className={cn(
                    'text-[13px] font-semibold leading-snug',
                    step.status === 'done' &&
                      'text-[color:var(--t2)] line-through decoration-[color:var(--line2)]',
                    step.status === 'current' && 'text-[color:var(--t1)]',
                    step.status === 'pending' && 'text-[color:var(--t2)]',
                  )}
                >
                  {step.title}
                </p>
                <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t2)]">
                  {step.detail}
                </p>
                <Link
                  href={step.href}
                  className={cn(
                    'mt-2 inline-flex items-center gap-1 text-[12px] font-semibold transition-colors',
                    step.status === 'current'
                      ? 'text-[color:var(--blue)] hover:underline'
                      : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                  )}
                >
                  {step.linkLabel}
                  <ArrowRight className="size-3.5 shrink-0" aria-hidden />
                </Link>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function PreviewKpiTile({
  label,
  icon: Icon,
  iconShell,
  ghostValue,
}: {
  label: string;
  icon: LucideIcon;
  iconShell: string;
  ghostValue: string;
}) {
  return (
    <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] p-3.5 shadow-[0_2px_10px_rgba(0,0,0,0.18)]">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-medium leading-snug text-[color:var(--t2)]">{label}</p>
        <div
          className={cn(
            'flex size-7 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset',
            iconShell,
          )}
        >
          <Icon className="size-3.5" strokeWidth={2} aria-hidden />
        </div>
      </div>
      <p className="mt-2.5 text-[22px] font-semibold tabular-nums tracking-tight text-[color:color-mix(in_oklab,var(--t1)_30%,var(--t3))]">
        {ghostValue}
      </p>
      <div className="mt-2.5 h-1 w-14 rounded-full bg-[color:var(--line2)]" />
    </div>
  );
}

function OverviewPreviewMock() {
  const heatmapOpacities = [
    0.12, 0.22, 0.38, 0.18, 0.28, 0.45, 0.15, 0.32,
    0.2, 0.35, 0.5, 0.25, 0.4, 0.16, 0.3, 0.42,
    0.14, 0.26, 0.36, 0.22, 0.48, 0.18, 0.34, 0.28,
  ];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <PreviewKpiTile
          label="Enrolled reps"
          icon={Users}
          iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
          ghostValue="12"
        />
        <PreviewKpiTile
          label="Avg completion"
          icon={TrendingUp}
          iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
          ghostValue="68%"
        />
        <PreviewKpiTile
          label="Sessions"
          icon={BarChart2}
          iconShell={WORKSPACE_KPI_ICON_SHELL.orange}
          ghostValue="47"
        />
        <PreviewKpiTile
          label="Graduated"
          icon={GraduationCap}
          iconShell={WORKSPACE_KPI_ICON_SHELL.yellow}
          ghostValue="5"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] p-4 shadow-[0_2px_10px_rgba(0,0,0,0.14)]">
          <p className="text-[12px] font-medium text-[color:var(--t2)]">Completion trend</p>
          <svg viewBox="0 0 240 72" className="mt-3 h-[72px] w-full" aria-hidden>
            <defs>
              <linearGradient id="analytics-preview-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--blue)" stopOpacity="0.28" />
                <stop offset="100%" stopColor="var(--blue)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M4,52 L44,46 L84,40 L124,30 L164,34 L204,22 L236,26 L236,72 L4,72 Z"
              fill="url(#analytics-preview-fill)"
            />
            <polyline
              fill="none"
              stroke="var(--blue)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points="4,52 44,46 84,40 124,30 164,34 204,22 236,26"
            />
          </svg>
        </div>

        <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] p-4 shadow-[0_2px_10px_rgba(0,0,0,0.14)]">
          <p className="text-[12px] font-medium text-[color:var(--t2)]">Progress heatmap</p>
          <div className="mt-3 grid grid-cols-8 gap-1">
            {heatmapOpacities.map((opacity, i) => (
              <div
                key={i}
                className="aspect-square rounded-[4px] bg-[color:var(--blue)]"
                style={{ opacity }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function SkillsPreviewMock() {
  const reps = [
    { name: 'Alex M.', initials: 'AM', score: 72 },
    { name: 'Jordan K.', initials: 'JK', score: 58 },
    { name: 'Sam R.', initials: 'SR', score: 81 },
    { name: 'Taylor L.', initials: 'TL', score: 45 },
  ];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <PreviewKpiTile
          label="Team avg skill"
          icon={BarChart2}
          iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
          ghostValue="64"
        />
        <PreviewKpiTile
          label="Reps tracked"
          icon={Users}
          iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
          ghostValue="8"
        />
        <PreviewKpiTile
          label="Strongest"
          icon={TrendingUp}
          iconShell={WORKSPACE_KPI_ICON_SHELL.emerald}
          ghostValue="Tone"
        />
        <PreviewKpiTile
          label="Coaching focus"
          icon={Target}
          iconShell={WORKSPACE_KPI_ICON_SHELL.orange}
          ghostValue="Pacing"
        />
      </div>

      <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] p-4 shadow-[0_2px_10px_rgba(0,0,0,0.14)]">
        <p className="text-[12px] font-medium text-[color:var(--t2)]">Rep skill scores</p>
        <ul className="mt-3 space-y-3">
          {reps.map((rep) => (
            <li key={rep.name} className="flex items-center gap-3">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[10px] font-semibold text-[color:var(--blue)] ring-1 ring-[color:var(--line2)]">
                {rep.initials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="truncate text-[12px] font-medium text-[color:color-mix(in_oklab,var(--t1)_35%,var(--t3))]">
                    {rep.name}
                  </span>
                  <span className="shrink-0 text-[11px] font-semibold tabular-nums text-[color:color-mix(in_oklab,var(--t1)_30%,var(--t3))]">
                    {rep.score}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[color:var(--line2)]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[color:color-mix(in_oklab,var(--blue)_55%,var(--line2))] to-[color:var(--blue)]"
                    style={{ width: `${rep.score}%` }}
                  />
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function AnalyticsPreviewSection({ variant }: { variant: 'overview' | 'skills' }) {
  const PreviewIcon = variant === 'skills' ? Target : BarChart2;

  return (
    <section aria-label="Analytics preview" className="min-w-0 mt-6 pt-2">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] ring-1 ring-[color:color-mix(in_oklab,var(--blue)_25%,var(--line2))]">
          <PreviewIcon className="size-4 text-[color:var(--blue)]" aria-hidden />
        </span>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
            Preview
          </p>
          <h3 className="mt-0.5 text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-base">
            {variant === 'skills' ? 'What team skill analytics looks like' : 'What your dashboard will look like'}
          </h3>
          <p className="mt-1 text-[12px] text-[color:var(--t3)]">
            Sample layout , your real numbers replace this automatically.
          </p>
        </div>
      </div>

      <div
        className="relative overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-4 shadow-[0_2px_14px_rgba(0,0,0,0.2)] sm:p-5"
        aria-hidden
      >
        <span className="absolute right-4 top-4 z-[1] rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
          Sample
        </span>
        <div className="pointer-events-none select-none pt-1">
          {variant === 'skills' ? <SkillsPreviewMock /> : <OverviewPreviewMock />}
        </div>
      </div>
    </section>
  );
}

export type AnalyticsEmptyStateProps = {
  phase: WorkspaceOnboardingPhase | null;
  onboardingReady: boolean;
  hasTeam: boolean;
  moduleCount?: number;
  totalEnrolled?: number;
  title?: string;
  description?: string;
  variant?: 'overview' | 'skills';
};

export function AnalyticsEmptyState({
  phase,
  onboardingReady,
  hasTeam,
  moduleCount = 0,
  totalEnrolled = 0,
  title,
  description,
  variant = 'overview',
}: AnalyticsEmptyStateProps) {
  const effectivePhase = phase ? onboardingAssignCtaPhase(phase) : null;
  const defaultCopy =
    effectivePhase && onboardingReady
      ? workspaceEmptyStateCopy(effectivePhase)
      : {
          title: 'No analytics data yet',
          description:
            'This dashboard fills in once reps are invited, enrolled on a course, and complete practice sessions.',
        };

  const heading = humanizeDisplayText(title || defaultCopy.title || workspaceCopy.firstRun.title);
  const body = humanizeDisplayText(
    description || whyEmptyMessage(hasTeam, moduleCount, totalEnrolled, variant),
  );

  return (
    <div className="page-enter flex flex-col gap-[14px]">
      <section aria-label="Get started" className={GET_STARTED_BANNER}>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
          Get started
        </p>
        <h2 className="mt-2 text-[clamp(1.25rem,2.5vw,1.5rem)] font-semibold tracking-[-0.03em] text-[color:var(--t1)]">
          {heading}
        </h2>
        <p className="mt-2 max-w-[48ch] text-[14px] leading-relaxed text-[color:var(--t2)]">
          {body}
        </p>
        <div className="mt-5">
          <WorkspaceOnboardingEmptyActions
            phase={phase}
            loading={!onboardingReady}
            variant="repProgress"
            assignHref="/library?tab=courses"
            createCourseHref="/library/create?cohort=new_hire&from=workspace"
            className={WORKSPACE_CTA_CLASS}
          />
        </div>
      </section>

      <AnalyticsPreviewSection variant={variant} />

      <SetupChecklist
        hasTeam={hasTeam}
        moduleCount={moduleCount}
        totalEnrolled={totalEnrolled}
      />
    </div>
  );
}
