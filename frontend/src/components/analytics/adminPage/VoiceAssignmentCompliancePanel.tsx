'use client';

import { useMemo } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { A_FOCUS, EmptyPanel, ProgressBar } from '@/components/analytics/analyticsUi';
import {
  ADMIN_EMPTY,
  AdminChartCard,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { DonutChart, type DonutChartSegment } from '@/components/ui/donut-chart';
import {
  formatPracticeDate,
  scoreFill,
  truncateLabel,
  type VoiceAssignmentCompliance,
} from '@/lib/analytics/voiceAnalyticsDerived';
import { cn } from '@/lib/utils';

type Props = {
  compliance: VoiceAssignmentCompliance;
  onRepClick?: (userId: string) => void;
};

export function VoiceAssignmentCompliancePanel({ compliance, onRepClick }: Props) {
  const segments: DonutChartSegment[] = useMemo(
    () =>
      [
        { value: compliance.completed, color: 'var(--g)', label: 'Done' },
        { value: compliance.inProgress, color: 'var(--a)', label: 'In progress' },
        { value: compliance.notStarted, color: 'var(--t3)', label: 'Not started' },
      ].filter((s) => s.value > 0),
    [compliance.completed, compliance.inProgress, compliance.notStarted],
  );

  const lagging = compliance.lagging.slice(0, 4);
  const pct = compliance.completedPct ?? 0;

  if (compliance.total === 0) {
    return (
      <div className="flex h-full min-h-[360px] flex-col">
        <AdminChartCard
          title="Assignments"
          subtitle="Track whether assigned Training Hub scenarios get finished."
          icon={ClipboardCheck}
          iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
          height="md"
        >
          <EmptyPanel
            title="No assignments"
            hint="Assign scenarios from the coaching queue to measure completion here."
            minHeight={0}
          />
        </AdminChartCard>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-[360px] flex-col [&_>div]:h-full [&_>div]:min-h-0">
      <AdminChartCard
        title="Assignments"
        subtitle={`${compliance.completed} of ${compliance.total} completed`}
        icon={ClipboardCheck}
        iconShell={
          pct < 50 ? WORKSPACE_KPI_ICON_SHELL.orange : WORKSPACE_KPI_ICON_SHELL.emerald
        }
        height="md"
        footer={
          <ul className="space-y-1">
            <li className="pb-1 text-sn-xs font-medium text-[color:var(--t2)]">
              Open assignments
            </li>
            {lagging.length === 0 ? (
              <li className="text-sn-xs text-[color:var(--t2)]">All assignments completed.</li>
            ) : (
              lagging.map((r) => (
                <li key={`${r.scenarioId}-${r.userId}`}>
                  <button
                    type="button"
                    onClick={() => onRepClick?.(r.userId)}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 rounded-[8px] px-2 py-1.5 text-left hover:bg-[color:var(--s2)]/50',
                      A_FOCUS,
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span
                        className="block text-sn-sm font-medium leading-snug text-[color:var(--t1)] [overflow-wrap:anywhere]"
                        title={r.name}
                      >
                        {r.name}
                      </span>
                      <span className="block truncate text-sn-xs text-[color:var(--t2)]">
                        {truncateLabel(r.scenarioTitle, 26)} · {r.statusLabel}
                        {r.lastPracticedAt
                          ? ` · ${formatPracticeDate(r.lastPracticedAt)}`
                          : ''}
                      </span>
                    </span>
                    <span
                      className="shrink-0 text-sn-sm font-semibold tabular-nums"
                      style={{
                        color: r.avgScore == null ? 'var(--t3)' : scoreFill(r.avgScore),
                      }}
                    >
                      {r.avgScore == null ? ADMIN_EMPTY : Math.round(r.avgScore)}
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
        }
      >
        <div className="flex h-full items-center gap-5">
          <div className="shrink-0">
            <DonutChart
              data={segments}
              size={128}
              strokeWidth={14}
              centerContent={
                <div className="text-center">
                  <p
                    className={cn(
                      'text-sn-lg font-semibold tabular-nums tracking-[-0.03em]',
                      pct < 50 ? 'text-[color:var(--a)]' : 'text-[color:var(--t1)]',
                    )}
                  >
                    {compliance.completedPct == null ? ADMIN_EMPTY : `${pct}%`}
                  </p>
                  <p className="mt-0.5 text-[9px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
                    Done
                  </p>
                </div>
              }
            />
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <div className="space-y-1.5">
              {[
                { label: 'Done', value: compliance.completed, color: 'var(--g)' },
                { label: 'In progress', value: compliance.inProgress, color: 'var(--a)' },
                { label: 'Not started', value: compliance.notStarted, color: 'var(--t3)' },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-2 text-sn-sm">
                  <span className="inline-flex items-center gap-2 text-[color:var(--t2)]">
                    <span
                      className="size-2 rounded-full"
                      style={{ background: row.color }}
                      aria-hidden
                    />
                    {row.label}
                  </span>
                  <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
            <ProgressBar value={pct} tone={pct < 50 ? 'amber' : 'info'} size="sm" />
          </div>
        </div>
      </AdminChartCard>
    </div>
  );
}
