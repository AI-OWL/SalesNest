'use client';

import { CheckCircle2, HeartPulse, ListTree, TrendingUp, Users } from 'lucide-react';
import { A_META } from '@/components/analytics/analyticsUi';
import {
  ADMIN_SECTION_TITLE,
  AdminMetricRow,
  type AdminMetric,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import type { DnaSummary } from '@/lib/analytics/onboardingAnalyticsDerived';
import { cn } from '@/lib/utils';

export function buildOnboardingMetrics(
  summary: DnaSummary,
  opts?: { enrolled?: number; qualityGaps?: number },
): AdminMetric[] {
  const qualityGaps = opts?.qualityGaps ?? summary.gapCount;
  const enrolled = opts?.enrolled ?? 0;

  return [
    {
      title: 'DNA health',
      value: `${summary.overallPct}%`,
      caption:
        summary.overallPct >= summary.dnaThreshold
          ? `Above ${summary.dnaThreshold}% threshold`
          : `Needs ${summary.dnaThreshold}%+ to unlock`,
      icon: HeartPulse,
      iconShell:
        summary.overallPct >= summary.dnaThreshold
          ? WORKSPACE_KPI_ICON_SHELL.emerald
          : WORKSPACE_KPI_ICON_SHELL.orange,
      report: {
        why: 'How complete company knowledge is.',
        parts: [
          { label: 'Score', value: `${summary.overallPct}%` },
          { label: 'Needed', value: `${summary.dnaThreshold}%` },
          { label: 'Lowest area', value: summary.worstArea?.label ?? 'None' },
        ],
        ramp:
          summary.overallPct >= summary.dnaThreshold
            ? 'Company knowledge is ready.'
            : `Fill ${summary.worstArea?.label ?? 'the lowest area'} to unlock training.`,
      },
    },
    {
      title: 'Quality gaps',
      value: String(qualityGaps),
      caption: `${summary.onTrackCount}/5 areas on track`,
      icon: ListTree,
      iconShell:
        qualityGaps > 0 ? WORKSPACE_KPI_ICON_SHELL.orange : WORKSPACE_KPI_ICON_SHELL.emerald,
      report: {
        why: 'Company knowledge areas under the ready line.',
        parts: [
          { label: 'Open gaps', value: String(qualityGaps) },
          { label: 'On track', value: `${summary.onTrackCount} of 5` },
        ],
        ramp: qualityGaps > 0 ? 'Fill the first open gap.' : 'Every area is on track.',
      },
    },
    {
      title: 'Team enrolled',
      value: String(enrolled),
      caption: summary.hasPublishedCourse
        ? `${summary.publishedCourseCount} published course${summary.publishedCourseCount === 1 ? '' : 's'}`
        : 'Publish a course to go live',
      icon: summary.orgReady ? CheckCircle2 : Users,
      iconShell: summary.orgReady
        ? WORKSPACE_KPI_ICON_SHELL.emerald
        : WORKSPACE_KPI_ICON_SHELL.amber,
      report: {
        why: 'Reps who can start Hatch.',
        parts: [
          { label: 'Enrolled', value: String(enrolled) },
          { label: 'Published training', value: String(summary.publishedCourseCount) },
        ],
        ramp: summary.hasPublishedCourse
          ? 'New hires can start.'
          : 'Publish training so new hires can start.',
      },
    },
    {
      title: 'Potential gain',
      value: `+${summary.remainingGain}%`,
      caption: summary.remainingGain > 0 ? 'If priority gaps are filled' : 'No open DNA gaps',
      icon: TrendingUp,
      iconShell:
        summary.remainingGain > 0
          ? WORKSPACE_KPI_ICON_SHELL.sky
          : WORKSPACE_KPI_ICON_SHELL.emerald,
      report: {
        why: 'Points left if the open gaps are filled.',
        parts: [{ label: 'Still open', value: `+${summary.remainingGain}%` }],
        ramp:
          summary.remainingGain > 0
            ? 'Fill the priority gap to pick up these points.'
            : 'Nothing left to gain.',
      },
    },
  ];
}

export function OnboardingPageHeader({
  summary,
  freshnessLabel,
  enrolled = 0,
  qualityGaps,
}: {
  summary: DnaSummary;
  freshnessLabel?: string | null;
  enrolled?: number;
  qualityGaps?: number;
}) {
  const status = summary.orgReady
    ? 'Training ready — DNA and published course thresholds met.'
    : summary.hasGaps
      ? 'Fill the highest-leverage gaps below to unlock readiness.'
      : 'Complete onboarding to unlock area scores and readiness gates.';

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-1.5 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <h2 className={ADMIN_SECTION_TITLE}>Company Information</h2>
          <p className={cn('mt-1.5 max-w-[56ch]', A_META)}>{status}</p>
        </div>
        {freshnessLabel ? (
          <p className="shrink-0 text-sn-xs tabular-nums text-[color:var(--t2)]">
            {freshnessLabel}
          </p>
        ) : null}
      </header>
      <AdminMetricRow
        metrics={buildOnboardingMetrics(summary, { enrolled, qualityGaps })}
      />
    </div>
  );
}
