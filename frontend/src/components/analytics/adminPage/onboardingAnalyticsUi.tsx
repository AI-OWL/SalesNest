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
    },
    {
      title: 'Quality gaps',
      value: String(qualityGaps),
      caption: `${summary.onTrackCount}/5 areas on track`,
      icon: ListTree,
      iconShell:
        qualityGaps > 0 ? WORKSPACE_KPI_ICON_SHELL.orange : WORKSPACE_KPI_ICON_SHELL.emerald,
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
          <h2 className={ADMIN_SECTION_TITLE}>Company DNA</h2>
          <p className={cn('mt-1.5 max-w-[56ch]', A_META)}>{status}</p>
        </div>
        {freshnessLabel ? (
          <p className="shrink-0 text-[12px] tabular-nums text-[color:var(--t2)]">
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
