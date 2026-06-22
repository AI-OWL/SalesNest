'use client';

import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Circle,
  Clock3,
  Layers3,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ENTERPRISE_SURFACE_PANEL } from '@/components/layout/enterprisePageChrome';
import { WorkspaceOnboardingEmptyActions } from '@/components/workspace/WorkspaceOnboardingEmptyActions';
import {
  onboardingAssignCtaPhase,
  workspaceEmptyStateCopy,
  type WorkspaceOnboardingPhase,
} from '@/lib/workspace/workspaceOnboardingCta';
import { cn } from '@/lib/utils';

const PREVIEW_VELOCITY = [
  { label: 'Mon', value: 42 },
  { label: 'Tue', value: 48 },
  { label: 'Wed', value: 55 },
  { label: 'Thu', value: 61 },
  { label: 'Fri', value: 68 },
];

const PREVIEW_ENGAGEMENT = [
  { name: 'Active', value: 8, fill: '#3b82f6' },
  { name: 'Completed', value: 5, fill: '#22c55e' },
  { name: 'Pending', value: 3, fill: '#64748b' },
];

const PREVIEW_MODULES = [
  { name: 'Discovery', value: 92 },
  { name: 'Objections', value: 78 },
  { name: 'Closing', value: 64 },
  { name: 'Follow-up', value: 51 },
];

const WHAT_YOU_WILL_SEE = [
  {
    icon: TrendingUp,
    title: 'Completion trends',
    detail: 'Track how fast your team moves through assigned courses over time.',
  },
  {
    icon: Users,
    title: 'Rep progress & engagement',
    detail: 'See who is active, who is stuck, and average scores by teammate.',
  },
  {
    icon: Target,
    title: 'Bottleneck modules',
    detail: 'Spot modules where reps spend the most time or fail most often.',
  },
  {
    icon: Activity,
    title: 'Practice activity',
    detail: 'Study time, session frequency, and skill scores as reps practice.',
  },
] as const;

const TIMELINE_STEPS = [
  { label: 'Assign a course', detail: 'Enroll reps from Library' },
  { label: 'Reps complete a session', detail: 'Practice call or module quiz' },
  { label: 'Data appears within 24h', detail: 'Charts populate after first activity' },
] as const;

type SetupStepStatus = 'done' | 'current' | 'pending';

type SetupStep = {
  id: string;
  title: string;
  detail: string;
  timeline?: string;
  href?: string;
  status: SetupStepStatus;
};

function resolveSetupSteps(
  phase: WorkspaceOnboardingPhase | null,
  hasTeam: boolean,
  moduleCount: number,
  totalEnrolled = 0,
): SetupStep[] {
  const rawPhase = phase ?? 'invite_team';
  const hasCourse = moduleCount > 0;
  const hasEnrollment = totalEnrolled > 0;

  let inviteStatus: SetupStepStatus = hasTeam ? 'done' : 'current';
  let courseStatus: SetupStepStatus = 'pending';
  let practiceStatus: SetupStepStatus = 'pending';
  const analyticsStatus: SetupStepStatus = 'pending';

  if (!hasTeam) {
    courseStatus = 'pending';
  } else if (hasEnrollment) {
    courseStatus = 'done';
    practiceStatus = 'current';
  } else if (rawPhase === 'create_course' && !hasCourse) {
    courseStatus = 'current';
  } else {
    courseStatus = 'current';
  }

  return [
    {
      id: 'invite',
      title: 'Invite teammates',
      detail: 'Add reps and managers to your workspace.',
      timeline: 'Day 1',
      href: '/team/invite',
      status: inviteStatus,
    },
    {
      id: 'course',
      title: hasCourse ? 'Assign a course' : 'Create & assign a course',
      detail: hasCourse
        ? 'Enroll your team on a course from Library.'
        : 'Build a lesson from Company DNA, then assign it to reps.',
      timeline: 'Day 1–2',
      href: hasCourse ? '/library?tab=courses' : '/library/create',
      status: courseStatus,
    },
    {
      id: 'practice',
      title: 'Reps complete a session',
      detail: 'At least one practice simulation or module completion.',
      timeline: 'Day 2–3',
      status: practiceStatus,
    },
    {
      id: 'analytics',
      title: 'Analytics populate',
      detail: 'Progress charts, scores, and heatmaps usually appear within 24 hours.',
      timeline: 'Within 24h',
      status: analyticsStatus,
    },
  ];
}

function StepStatusIcon({ status }: { status: SetupStepStatus }) {
  if (status === 'done') {
    return <CheckCircle2 className="size-4 shrink-0 text-[color:var(--g)]" aria-hidden />;
  }
  if (status === 'current') {
    return (
      <span
        className="flex size-4 shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)]/15 ring-2 ring-[color:var(--blue)]"
        aria-hidden
      >
        <span className="size-1.5 rounded-full bg-[color:var(--blue)]" />
      </span>
    );
  }
  return <Circle className="size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />;
}

type AnalyticsEmptyStateProps = {
  phase: WorkspaceOnboardingPhase | null;
  onboardingReady: boolean;
  hasTeam: boolean;
  moduleCount?: number;
  totalEnrolled?: number;
  title?: string;
  description?: string;
};

export function AnalyticsEmptyState({
  phase,
  onboardingReady,
  hasTeam,
  moduleCount = 0,
  totalEnrolled = 0,
  title,
  description,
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

  const heading = title || defaultCopy.title || 'No analytics data yet';
  const body =
    description ||
    defaultCopy.description ||
    'Invite reps, assign training, and check back after their first session.';

  const setupSteps = resolveSetupSteps(phase, hasTeam, moduleCount, totalEnrolled);

  return (
    <div className="mt-6 space-y-6">
      <section
        className={cn(
          ENTERPRISE_SURFACE_PANEL,
          'border-[color:color-mix(in_oklab,var(--blue)_25%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s2))] px-5 py-6 sm:px-7 sm:py-7',
        )}
      >
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
          Getting started
        </p>
        <h2 className="mt-1 text-[clamp(1.05rem,2vw,1.25rem)] font-semibold tracking-[-0.03em] text-[color:var(--t1)]">
          {heading}
        </h2>
        <p className="mt-2 max-w-[58ch] text-[13px] leading-relaxed text-[color:var(--t2)]">{body}</p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <WorkspaceOnboardingEmptyActions
            phase={phase}
            loading={!onboardingReady}
            variant="repProgress"
            assignHref="/library?tab=courses"
            className="[&_a]:inline-flex [&_a]:items-center [&_a]:justify-center [&_a]:gap-2 [&_a]:rounded-xl [&_a]:px-5 [&_a]:py-2.5 [&_a]:text-[13px]"
          />
          <Link
            href="/library"
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[color:var(--t2)] transition-colors hover:text-[color:var(--blue)]"
          >
            <Layers3 className="size-3.5" aria-hidden />
            Browse Library
          </Link>
        </div>
      </section>

      <section aria-label="What analytics will show">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="text-[14px] font-semibold text-[color:var(--t1)]">What you&apos;ll see here</h3>
          <span className="text-[11px] text-[color:var(--t3)]">Once reps start practicing</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {WHAT_YOU_WILL_SEE.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className={cn(ENTERPRISE_SURFACE_PANEL, 'flex gap-3 px-4 py-4')}
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[color:var(--s3)] ring-1 ring-[color:var(--line2)]">
                  <Icon className="size-4 text-[color:var(--blue)]" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[color:var(--t1)]">{item.title}</p>
                  <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t2)]">{item.detail}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section aria-label="Sample analytics preview" className="relative">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[14px] font-semibold text-[color:var(--t1)]">Preview</h3>
          <span className="rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">
            Sample data
          </span>
        </div>

        <div
          className={cn(
            ENTERPRISE_SURFACE_PANEL,
            'pointer-events-none relative select-none overflow-hidden p-4 opacity-[0.72] sm:p-5',
          )}
          aria-hidden
        >
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: 'Team completion', value: '68%', icon: TrendingUp },
              { label: 'Active reps', value: '12', icon: Users },
              { label: 'Avg score', value: '82', icon: Target },
              { label: 'Sessions / week', value: '47', icon: BarChart3 },
            ].map((stat) => {
              const Icon = stat.icon;
              return (
                <div
                  key={stat.label}
                  className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-3"
                >
                  <div className="flex items-center gap-2">
                    <Icon className="size-3.5 text-[color:var(--blue)]" />
                    <span className="text-[10px] font-medium uppercase tracking-wide text-[color:var(--t3)]">
                      {stat.label}
                    </span>
                  </div>
                  <p className="mt-2 text-[20px] font-bold tabular-nums tracking-tight text-[color:var(--t1)]">
                    {stat.value}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 pb-3 pt-4 lg:col-span-2">
              <p className="mb-2 text-[12px] font-semibold text-[color:var(--t1)]">Team velocity</p>
              <div className="h-[140px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={PREVIEW_VELOCITY} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="analyticsPreviewVel" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#22c55e" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 10, fill: 'var(--t3)' }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fontSize: 10, fill: 'var(--t3)' }}
                      tickLine={false}
                      axisLine={false}
                      width={28}
                    />
                    <Tooltip content={() => null} />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke="#22c55e"
                      fill="url(#analyticsPreviewVel)"
                      strokeWidth={2}
                      dot={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 pb-3 pt-4">
              <p className="mb-2 text-[12px] font-semibold text-[color:var(--t1)]">Engagement mix</p>
              <div className="h-[140px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={PREVIEW_ENGAGEMENT}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={36}
                      outerRadius={56}
                      paddingAngle={2}
                    >
                      {PREVIEW_ENGAGEMENT.map((entry) => (
                        <Cell key={entry.name} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Tooltip content={() => null} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 pb-3 pt-4 lg:col-span-3">
              <p className="mb-2 text-[12px] font-semibold text-[color:var(--t1)]">Modules completed by rep</p>
              <div className="h-[120px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={PREVIEW_MODULES} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
                    <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 10, fill: 'var(--t3)' }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fontSize: 10, fill: 'var(--t3)' }}
                      tickLine={false}
                      axisLine={false}
                      width={28}
                    />
                    <Tooltip content={() => null} />
                    <Bar dataKey="value" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        aria-label="Setup timeline"
        className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 py-5 sm:px-6')}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-[14px] font-semibold text-[color:var(--t1)]">How data appears</h3>
            <p className="mt-1 text-[12px] text-[color:var(--t2)]">
              A typical path from setup to your first analytics snapshot.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] px-2.5 py-1 text-[11px] font-medium text-[color:var(--t2)]">
            <Clock3 className="size-3 text-[color:var(--blue)]" aria-hidden />
            Usually within 24 hours
          </span>
        </div>

        <ol className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
          {TIMELINE_STEPS.map((step, index) => (
            <li
              key={step.label}
              className="relative flex min-w-0 items-start gap-3 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3.5"
            >
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)]/12 text-[11px] font-bold tabular-nums text-[color:var(--blue)]">
                {index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-[color:var(--t1)]">{step.label}</p>
                <p className="mt-0.5 text-[12px] leading-relaxed text-[color:var(--t2)]">{step.detail}</p>
              </div>
              {index < TIMELINE_STEPS.length - 1 ? (
                <ArrowRight
                  className="absolute -right-2 top-1/2 hidden size-4 -translate-y-1/2 text-[color:var(--t3)] md:block"
                  aria-hidden
                />
              ) : null}
            </li>
          ))}
        </ol>
      </section>

      <section aria-label="Setup checklist" className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 py-5 sm:px-6')}>
        <h3 className="text-[14px] font-semibold text-[color:var(--t1)]">Setup checklist</h3>
        <p className="mt-1 text-[12px] text-[color:var(--t2)]">
          Complete these steps to unlock team analytics on this page.
        </p>

        <ol className="mt-4 space-y-0 divide-y divide-[color:var(--line2)] rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)]">
          {setupSteps.map((step) => (
            <li
              key={step.id}
              className={cn(
                'flex flex-wrap items-start gap-3 px-4 py-3.5 sm:items-center',
                step.status === 'current' && 'bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s1))]',
              )}
            >
              <StepStatusIcon status={step.status} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p
                    className={cn(
                      'text-[13px] font-semibold',
                      step.status === 'pending' ? 'text-[color:var(--t2)]' : 'text-[color:var(--t1)]',
                    )}
                  >
                    {step.title}
                  </p>
                  {step.timeline ? (
                    <span className="rounded-md bg-[color:var(--s3)] px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-[color:var(--t3)]">
                      {step.timeline}
                    </span>
                  ) : null}
                  {step.status === 'current' ? (
                    <span className="rounded-md bg-[color:var(--blue)]/12 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--blue)]">
                      Next step
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 text-[12px] leading-relaxed text-[color:var(--t2)]">{step.detail}</p>
              </div>
              {step.href && step.status !== 'done' ? (
                <Link
                  href={step.href}
                  className="inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold text-[color:var(--blue)] hover:opacity-80"
                >
                  Go
                  <ArrowRight className="size-3" aria-hidden />
                </Link>
              ) : null}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
