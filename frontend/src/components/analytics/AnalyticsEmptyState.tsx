'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Circle,
  Layers3,
  MessageSquare,
  Radar,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  ENTERPRISE_SURFACE_PANEL,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { AnalyticsDashboardPreview } from '@/components/analytics/AnalyticsDashboardPreview';
import { AnalyticsPageQuickLinks } from '@/components/analytics/AnalyticsPageQuickLinks';
import { WorkspaceOnboardingEmptyActions } from '@/components/workspace/WorkspaceOnboardingEmptyActions';
import {
  onboardingAssignCtaPhase,
  workspaceEmptyStateCopy,
  type WorkspaceOnboardingPhase,
} from '@/lib/workspace/workspaceOnboardingCta';
import { cn } from '@/lib/utils';

const OVERVIEW_FEATURES = [
  { icon: TrendingUp, title: 'Completion trends', detail: 'Course progress over time.' },
  { icon: Users, title: 'Rep engagement', detail: 'Who is active, stuck, or idle.' },
  { icon: Target, title: 'Bottleneck modules', detail: 'Where reps spend the most time.' },
  { icon: Activity, title: 'Practice activity', detail: 'Sessions and skill scores.' },
] as const;

const SKILLS_FEATURES = [
  { icon: Radar, title: 'Skill radar', detail: 'Eight voice dimensions at a glance.' },
  { icon: Users, title: 'Rep profiles', detail: 'Strengths and gaps per rep.' },
  { icon: Target, title: 'Coaching focus', detail: 'Team-wide priority areas.' },
  { icon: MessageSquare, title: 'Session history', detail: 'Scored calls and trends.' },
] as const;

const TIMELINE_STEPS = [
  'Assign a course',
  'Reps complete a session',
  'Data within 24h',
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

function SectionEyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[color:var(--t2)]">
      {children}
    </p>
  );
}

function PanelSectionHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex shrink-0 items-start justify-between gap-3">
      <div className="min-w-0">
        <SectionEyebrow>{eyebrow}</SectionEyebrow>
        <h3 className="mt-0.5 text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
          {title}
        </h3>
        <p className="mt-1.5 min-h-[2.5rem] max-w-[42ch] text-[12px] leading-relaxed text-[color:var(--t2)]">
          {description}
        </p>
      </div>
      {action}
    </div>
  );
}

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
        ? 'Enroll your team from Library.'
        : 'Build a lesson from Company DNA, then assign it.',
      timeline: 'Day 1–2',
      href: hasCourse ? '/library?tab=courses' : '/library/create',
      status: courseStatus,
    },
    {
      id: 'practice',
      title: 'Reps complete a session',
      detail: 'One practice simulation or module completion.',
      timeline: 'Day 2–3',
      status: practiceStatus,
    },
    {
      id: 'analytics',
      title: 'Analytics populate',
      detail: 'Charts and scores usually appear within 24 hours.',
      timeline: 'Within 24h',
      status: analyticsStatus,
    },
  ];
}

function StepStatusIcon({ status }: { status: SetupStepStatus }) {
  if (status === 'done') {
    return (
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--g)_12%,var(--s3))]">
        <CheckCircle2 className="size-3.5 text-[color:var(--g)]" aria-hidden />
      </span>
    );
  }
  if (status === 'current') {
    return (
      <span
        className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)]/12 ring-2 ring-[color:var(--blue)]/30"
        aria-hidden
      >
        <span className="size-2 rounded-full bg-[color:var(--blue)]" />
      </span>
    );
  }
  return (
    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] ring-1 ring-[color:var(--line2)]">
      <Circle className="size-3.5 text-[color:var(--t3)]" aria-hidden />
    </span>
  );
}

type AnalyticsEmptyStateProps = {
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

  const heading = title || defaultCopy.title || 'No analytics data yet';
  const body =
    description ||
    defaultCopy.description ||
    'Invite reps, assign training, and check back after their first session.';

  const setupSteps = resolveSetupSteps(phase, hasTeam, moduleCount, totalEnrolled);
  const features = variant === 'skills' ? SKILLS_FEATURES : OVERVIEW_FEATURES;
  const previewTitle = variant === 'skills' ? 'Team skill analytics' : 'Team analytics';

  return (
    <div className="page-enter flex flex-col gap-6 lg:gap-8">
      <section
        aria-label="Get started"
        className="rounded-2xl border border-[color:var(--bb)] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s2))] px-6 py-6 sm:px-8 sm:py-7"
      >
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between lg:gap-10">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
              Get started
            </p>
            <h2 className="mt-2 text-[clamp(1.2rem,2.4vw,1.55rem)] font-semibold tracking-[-0.03em] text-[color:var(--t1)]">
              {heading}
            </h2>
            <p className="mt-2 max-w-[52ch] text-[13px] leading-relaxed text-[color:var(--t2)]">{body}</p>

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
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-[9px] border border-[color:var(--line2)]',
                  'bg-[color:var(--s3)] px-3.5 py-2 text-[12px] font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s4)]',
                )}
              >
                <Layers3 className="size-3.5 text-[color:var(--t2)]" aria-hidden />
                Browse Library
              </Link>
            </div>
          </div>

          <div className="w-full shrink-0 lg:max-w-[340px]">
            <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[color:var(--t2)]">
              Typical timeline
            </p>
            <ol className="mt-3 space-y-2">
              {TIMELINE_STEPS.map((step, index) => (
                <li
                  key={step}
                  className="flex items-center gap-3 rounded-[10px] bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s3))] px-3 py-2.5"
                >
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)]/15 text-[11px] font-bold tabular-nums text-[color:var(--blue)]">
                    {index + 1}
                  </span>
                  <span className="text-[12px] font-medium text-[color:var(--t1)]">{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 items-stretch gap-6 xl:grid-cols-12 xl:gap-8">
        <section
          aria-label="Setup checklist"
          className={cn(
            ENTERPRISE_SURFACE_PANEL,
            'flex min-h-[420px] flex-col xl:col-span-5 px-5 py-5 sm:px-6',
          )}
        >
          <PanelSectionHeader
            eyebrow="Setup"
            title="Checklist"
            description="Complete these steps to unlock live data on this page."
          />

          <ol className="mt-4 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)]">
            {setupSteps.map((step, index) => (
              <li
                key={step.id}
                className={cn(
                  'flex flex-1 items-center gap-3 px-4 py-3',
                  index > 0 && 'border-t border-[color:var(--line2)]',
                  step.status === 'current' &&
                    'bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s1))]',
                )}
              >
                <StepStatusIcon status={step.status} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p
                      className={cn(
                        'text-[13px] font-semibold leading-snug',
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
                  </div>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-[color:var(--t2)]">{step.detail}</p>
                </div>
                {step.href && step.status !== 'done' ? (
                  <Link
                    href={step.href}
                    className="inline-flex shrink-0 items-center gap-0.5 rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-1.5 text-[11px] font-semibold text-[color:var(--blue)] transition-colors hover:bg-[color:var(--s3)]"
                  >
                    Open
                    <ArrowRight className="size-3" aria-hidden />
                  </Link>
                ) : null}
              </li>
            ))}
          </ol>
        </section>

        <section
          aria-label="Sample analytics preview"
          className={cn(
            ENTERPRISE_SURFACE_PANEL,
            'flex min-h-[420px] min-w-0 flex-col xl:col-span-7 px-5 py-5 sm:px-6',
          )}
        >
          <PanelSectionHeader
            eyebrow="Preview"
            title={previewTitle}
            description="Same charts and layout as the live page — shown here with sample data."
            action={
              <span className="hidden shrink-0 rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] px-2.5 py-1 text-[10px] font-medium uppercase tracking-wide text-[color:var(--t3)] sm:inline-flex">
                Sample
              </span>
            }
          />

          <div className="mt-4 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-3 sm:p-4">
            <AnalyticsDashboardPreview variant={variant} fillHeight />
          </div>
        </section>
      </div>

      <section aria-label="What analytics will show" className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 py-5 sm:px-6')}>
        <SectionEyebrow>When you&apos;re live</SectionEyebrow>
        <h3 className="mt-0.5 text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
          What you&apos;ll see here
        </h3>
        <p className="mt-1.5 mb-4 max-w-[58ch] text-[12px] leading-relaxed text-[color:var(--t2)]">
          Once reps are enrolled and practicing, this page fills with real metrics and trends.
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {features.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className={cn(ENTERPRISE_SURFACE_STATIC, 'bg-[color:var(--s1)] px-4 py-3.5')}
              >
                <div className="flex items-start gap-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[color:var(--s3)] ring-1 ring-[color:var(--line2)]">
                    <Icon className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[color:var(--t1)]">{item.title}</p>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-[color:var(--t2)]">{item.detail}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <AnalyticsPageQuickLinks variant={variant} />
    </div>
  );
}
