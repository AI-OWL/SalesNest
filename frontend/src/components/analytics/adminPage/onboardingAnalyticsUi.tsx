'use client';

import { CheckCircle2, HeartPulse, ListTree, TrendingUp } from 'lucide-react';
import { A_EYEBROW } from '@/components/analytics/analyticsUi';
import {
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
      caption: 'Overall completeness',
      icon: HeartPulse,
      iconShell:
        summary.overallPct >= summary.dnaThreshold
          ? WORKSPACE_KPI_ICON_SHELL.emerald
          : WORKSPACE_KPI_ICON_SHELL.orange,
    },
    {
      title: 'Gap areas',
      value: String(summary.gapCount),
      caption: `Below ${summary.dnaThreshold}% threshold`,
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
        : 'Needs a published course',
      icon: CheckCircle2,
      iconShell: summary.orgReady
        ? WORKSPACE_KPI_ICON_SHELL.emerald
        : WORKSPACE_KPI_ICON_SHELL.amber,
    },
    {
      title: 'Potential gain',
      value: `+${summary.remainingGain}%`,
      caption: 'If all gaps are filled',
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
    <div className="space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <p className={A_EYEBROW}>Onboarding & DNA</p>
          <h2 className="text-[15px] font-semibold text-[color:var(--t1)] sm:text-[16px]">
            Company DNA snapshot
          </h2>
          <p className="max-w-xl text-[13px] leading-relaxed text-[color:var(--t2)]">
            {summary.orgReady
              ? 'Org is training-ready — DNA and published course thresholds met.'
              : summary.hasGaps
                ? `${summary.onTrackCount}/5 areas on track · ${summary.remainingGain}% potential gain remaining`
                : 'Complete Company DNA onboarding to unlock area scores and readiness.'}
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
