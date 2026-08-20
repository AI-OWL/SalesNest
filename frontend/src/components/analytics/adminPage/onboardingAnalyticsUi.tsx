'use client';

import { Activity, CheckCircle2, HeartPulse, ListTree } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { A_EYEBROW, A_FOCUS } from '@/components/analytics/analyticsUi';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import type { DnaSummary } from '@/lib/analytics/onboardingAnalyticsDerived';
import { cn } from '@/lib/utils';

export type OnboardingView = 'overview' | 'gaps';

function StatCell({
  label,
  value,
  hint,
  icon: Icon,
  shell,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: LucideIcon;
  shell: string;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3 px-4 py-4 sm:px-5">
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
          shell,
        )}
      >
        <Icon className="size-[18px]" strokeWidth={2} aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">{label}</p>
        <p className="mt-0.5 text-[18px] font-semibold tabular-nums tracking-[-0.03em] text-[color:var(--t1)]">
          {value}
        </p>
        {hint ? <p className="mt-0.5 truncate text-[11px] text-[color:var(--t2)]">{hint}</p> : null}
      </div>
    </div>
  );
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
  const tabs: { id: OnboardingView; label: string; count?: number }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'gaps', label: 'Gaps', count: summary.gapCount },
  ];

  return (
    <div className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden')}>
      <div className="flex flex-col gap-4 border-b border-[color:var(--line2)] p-5 sm:flex-row sm:items-end sm:justify-between sm:p-6">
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

        <div
          role="tablist"
          aria-label="Onboarding analytics view"
          className="inline-flex shrink-0 gap-1 rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)]/50 p-1"
        >
          {tabs.map((tab) => {
            const active = view === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onViewChange(tab.id)}
                className={cn(
                  'rounded-[10px] px-4 py-2.5 text-[13px] font-semibold transition-all',
                  A_FOCUS,
                  active
                    ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                    : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                )}
              >
                {tab.label}
                {tab.count != null && tab.count > 0 ? (
                  <span className="ml-1.5 tabular-nums text-[12px] font-medium text-[color:var(--t3)]">
                    {tab.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 divide-y divide-[color:var(--line2)] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <StatCell
          label="DNA health"
          value={`${summary.overallPct}%`}
          hint="Overall completeness"
          icon={HeartPulse}
          shell={
            summary.overallPct >= summary.dnaThreshold
              ? WORKSPACE_KPI_ICON_SHELL.emerald
              : WORKSPACE_KPI_ICON_SHELL.orange
          }
        />
        <StatCell
          label="Gap areas"
          value={String(summary.gapCount)}
          hint={`Below ${summary.dnaThreshold}% threshold`}
          icon={ListTree}
          shell={
            summary.gapCount > 0
              ? WORKSPACE_KPI_ICON_SHELL.orange
              : WORKSPACE_KPI_ICON_SHELL.emerald
          }
        />
        <StatCell
          label="Training ready"
          value={summary.orgReady ? 'Yes' : 'No'}
          hint={
            summary.hasPublishedCourse
              ? `${summary.publishedCourseCount} published course${summary.publishedCourseCount === 1 ? '' : 's'}`
              : 'Needs a published course'
          }
          icon={CheckCircle2}
          shell={
            summary.orgReady
              ? WORKSPACE_KPI_ICON_SHELL.emerald
              : WORKSPACE_KPI_ICON_SHELL.amber
          }
        />
        <StatCell
          label="RAG jobs"
          value={String(summary.ragJobsThisMonth)}
          hint="Doc indexing this month"
          icon={Activity}
          shell={WORKSPACE_KPI_ICON_SHELL.violet}
        />
      </div>
    </div>
  );
}
