'use client';

import { useMemo } from 'react';
import { ShieldCheck, ShieldAlert } from 'lucide-react';
import {
  A_META,
  IconWell,
  ProgressBar,
  ToneChip,
} from '@/components/analytics/analyticsUi';
import {
  ADMIN_EMPTY,
  AdminBlock,
  AdminPill,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { DonutChart, type DonutChartSegment } from '@/components/ui/donut-chart';
import type { CrmIntegrationsAnalyticsPayload } from '@/features/hatch-admin/api';
import { scoreTone } from '@/lib/analytics/voiceAnalyticsDerived';
import { cn } from '@/lib/utils';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';

type Objection = NonNullable<
  CrmIntegrationsAnalyticsPayload['field_intelligence']
>['objections'][number];

type Props = {
  objections: Objection[];
  connectedCrms: number;
  className?: string;
};

function freqWeight(label: string): number {
  if (label === 'very_common') return 3;
  if (label === 'common') return 2;
  if (label === 'occasional') return 1;
  return 0;
}

/**
 * CRM-native field → training coverage panel (not a coaching queue table).
 * Shows how much of CRM objection signal is covered by Training Hub scenarios.
 */
export function CrmFieldCoveragePanel({ objections, connectedCrms, className }: Props) {
  const stats = useMemo(() => {
    const covered = objections.filter((o) => o.scenario_exists).length;
    const gaps = objections.length - covered;
    const coveragePct =
      objections.length > 0 ? Math.round((covered / objections.length) * 100) : 0;
    const ranked = [...objections].sort((a, b) => {
      const gapFirst = Number(a.scenario_exists) - Number(b.scenario_exists);
      if (gapFirst !== 0) return gapFirst;
      return freqWeight(b.frequency_label) - freqWeight(a.frequency_label);
    });
    return { covered, gaps, coveragePct, ranked: ranked.slice(0, 8) };
  }, [objections]);

  const segments: DonutChartSegment[] = useMemo(() => {
    if (objections.length === 0) return [];
    return [
      { value: stats.covered, color: 'var(--g)', label: 'Covered' },
      { value: Math.max(stats.gaps, 0), color: 'var(--a)', label: 'Uncovered' },
    ].filter((s) => s.value > 0);
  }, [objections.length, stats.covered, stats.gaps]);

  const shell = cn(
    'flex min-h-0 flex-1 flex-col overflow-hidden rounded-[12px]',
    'border border-[color:color-mix(in_oklab,var(--t3)_34%,var(--s3))]',
    'bg-[color:var(--s3)]',
  );

  return (
    <AdminBlock
      title="Field → training coverage"
      subtitle="How CRM objections map into Training Hub scenarios — coverage first, not a coaching roster."
      className={cn('h-full', className)}
      action={
        objections.length > 0 ? (
          <AdminPill tone={stats.coveragePct >= 70 ? 'green' : stats.gaps > 0 ? 'amber' : 'neutral'}>
            <span className="tabular-nums">{stats.coveragePct}% covered</span>
          </AdminPill>
        ) : null
      }
    >
      {objections.length === 0 ? (
        <div className={cn(shell, 'justify-center px-4 py-4')}>
          <div className="flex items-start gap-3">
            <IconWell icon={ShieldAlert} shell={WORKSPACE_KPI_ICON_SHELL.amber} />
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[color:var(--t1)]">
                No CRM field objections yet
              </p>
              <p className={cn('mt-1.5 max-w-[52ch]', A_META)}>
                {connectedCrms > 0
                  ? 'Run a deal sync so objections land in Company DNA — coverage % appears here once texts exist.'
                  : 'Connect a CRM and sync deals to measure training coverage against real field pushback.'}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className={cn(shell, 'p-4')}>
          <div className="flex items-center gap-5">
            <div className="shrink-0">
              <DonutChart
                data={segments}
                size={112}
                strokeWidth={12}
                centerContent={
                  <div className="text-center">
                    <p
                      className={cn(
                        'text-[18px] font-semibold tabular-nums tracking-[-0.03em]',
                        stats.coveragePct < 50
                          ? 'text-[color:var(--a)]'
                          : 'text-[color:var(--t1)]',
                      )}
                    >
                      {stats.coveragePct}%
                    </p>
                    <p className="mt-0.5 text-[9px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
                      Covered
                    </p>
                  </div>
                }
              />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[12.5px]">
                <span className="inline-flex items-center gap-2 text-[color:var(--t2)]">
                  <ShieldCheck className="size-3.5 text-[color:var(--g)]" aria-hidden />
                  Matched scenarios
                </span>
                <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                  {stats.covered}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[12.5px]">
                <span className="inline-flex items-center gap-2 text-[color:var(--t2)]">
                  <ShieldAlert className="size-3.5 text-[color:var(--a)]" aria-hidden />
                  Uncovered gaps
                </span>
                <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                  {stats.gaps}
                </span>
              </div>
              <ProgressBar
                value={stats.coveragePct}
                tone={stats.coveragePct < 50 ? 'amber' : 'green'}
                size="sm"
              />
              <p className="text-[11px] text-[color:var(--t3)]">
                {stats.gaps > 0
                  ? `${stats.gaps} field objection${stats.gaps === 1 ? '' : 's'} still need a Training Hub drill.`
                  : 'Every extracted objection has a matching scenario.'}
              </p>
            </div>
          </div>

          <ul className="mt-4 space-y-1.5 border-t border-[color:var(--line2)]/70 pt-3">
            {stats.ranked.map((o, i) => {
              const bar = Math.max(18, 30 + freqWeight(o.frequency_label) * 22);
              return (
                <li key={`${o.rank}-${i}-${o.text.slice(0, 20)}`}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-medium text-[color:var(--t1)]">
                        {o.text}
                      </p>
                      <div className="mt-1 flex items-center gap-2">
                        <div className="h-1 min-w-[4rem] flex-1 overflow-hidden rounded-full bg-[color:var(--s2)]">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${bar}%`,
                              background: o.scenario_exists ? 'var(--g)' : 'var(--a)',
                            }}
                          />
                        </div>
                        <span className="shrink-0 text-[10.5px] text-[color:var(--t3)]">
                          {o.scenario_exists
                            ? o.scenario_title ?? 'Matched'
                            : o.gap_action}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <AdminPill tone={o.scenario_exists ? 'green' : 'amber'}>
                        {o.scenario_exists ? 'Covered' : 'Gap'}
                      </AdminPill>
                      {o.team_avg_score != null ? (
                        <ToneChip
                          tone={scoreTone(o.team_avg_score)}
                          className="tabular-nums"
                        >
                          {Math.round(o.team_avg_score)}
                        </ToneChip>
                      ) : (
                        <span className="text-[11px] tabular-nums text-[color:var(--t3)]">
                          {ADMIN_EMPTY}
                        </span>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </AdminBlock>
  );
}
