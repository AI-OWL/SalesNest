'use client';

import { CheckCircle2, HeartPulse, ListTree, TrendingUp } from 'lucide-react';
import {
  ADMIN_DENSE_STACK,
  AdminMetricRow,
  AdminSectionTabList,
  type AdminMetric,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import type { DnaSummary } from '@/lib/analytics/onboardingAnalyticsDerived';

export type OnboardingView = 'overview' | 'gaps';

export function buildOnboardingMetrics(summary: DnaSummary): AdminMetric[] {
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
      title: 'Gap areas',
      value: String(summary.gapCount),
      caption: `${summary.onTrackCount}/5 areas on track`,
      icon: ListTree,
      iconShell:
        summary.gapCount > 0
          ? WORKSPACE_KPI_ICON_SHELL.orange
          : WORKSPACE_KPI_ICON_SHELL.emerald,
    },
    {
      title: 'Training ready',
      value: summary.orgReady ? 'Yes' : 'No',
      caption: summary.hasPublishedCourse
        ? `${summary.publishedCourseCount} published course${summary.publishedCourseCount === 1 ? '' : 's'}`
        : 'Publish a course to go live',
      icon: CheckCircle2,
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

export function OnboardingAnalyticsHeader({
  summary,
  view,
  onViewChange,
}: {
  summary: DnaSummary;
  view: OnboardingView;
  onViewChange: (v: OnboardingView) => void;
}) {
  const tabs = [
    { id: 'overview' as const, label: 'Overview' },
    { id: 'gaps' as const, label: 'Gaps', count: summary.gapCount },
  ];

  return (
    <div className={ADMIN_DENSE_STACK}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <p className="text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">Company DNA</p>
          <p className="mt-1.5 max-w-[52ch] text-[12.5px] leading-relaxed text-[color:var(--t2)]">
            {summary.orgReady
              ? 'Training ready — DNA and published course thresholds met.'
              : summary.hasGaps
                ? 'Fill the highest-leverage gaps below to unlock readiness.'
                : 'Complete onboarding to unlock area scores and readiness gates.'}
          </p>
        </div>
        <AdminSectionTabList
          label="Onboarding analytics view"
          tabs={tabs}
          activeId={view}
          onChange={(id) => onViewChange(id as OnboardingView)}
        />
      </div>
      <AdminMetricRow metrics={buildOnboardingMetrics(summary)} />
    </div>
  );
}
