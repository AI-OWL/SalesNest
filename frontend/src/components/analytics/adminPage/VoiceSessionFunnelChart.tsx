'use client';

import { useMemo } from 'react';
import {
  EmptyPanel,
  ProgressBar,
} from '@/components/analytics/analyticsUi';
import {
  ADMIN_EMPTY,
  AdminPill,
  AdminSurfacePanel,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import type { VoiceFunnelStep } from '@/lib/analytics/voiceAnalyticsDerived';
import { Filter } from 'lucide-react';
import { cn } from '@/lib/utils';

type Props = {
  steps: VoiceFunnelStep[];
  abandoned: number;
  inProgress?: number;
  dropped?: number;
  droppedRatePct?: number | null;
};

export function VoiceSessionFunnelChart({
  steps,
  abandoned,
  inProgress = 0,
  dropped = 0,
  droppedRatePct = null,
}: Props) {
  const started = steps[0]?.count ?? 0;

  const biggestDrop = useMemo(() => {
    let best: { label: string; drop: number } | null = null;
    for (const s of steps) {
      if (s.dropPct != null && s.dropPct > 0 && (best == null || s.dropPct > best.drop)) {
        best = { label: s.label, drop: s.dropPct };
      }
    }
    return best;
  }, [steps]);

  const leakCount = abandoned + dropped;
  const actionHint =
    biggestDrop != null && biggestDrop.drop >= 15
      ? `Fix leakage before “${biggestDrop.label}” (−${biggestDrop.drop}% reach).`
      : leakCount > 0
        ? `${leakCount} sessions abandoned or dropped — coach completion habits.`
        : 'Funnel is healthy — keep volume and scoring coverage high.';

  if (started === 0) {
    return (
      <AdminSurfacePanel
        icon={Filter}
        iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
        title="Session funnel"
        subtitle="Started → completed → scored"
        className="h-full"
      >
        <EmptyPanel
          title="No practice yet"
          hint="When reps start voice or text training, this funnel fills."
          minHeight={0}
        />
      </AdminSurfacePanel>
    );
  }

  return (
    <AdminSurfacePanel
      icon={Filter}
      iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
      title="Session funnel"
      subtitle={actionHint}
      className="h-full"
    >
      <ol className="space-y-3">
        {steps.map((step, idx) => {
          const prev = idx > 0 ? steps[idx - 1] : null;
          return (
            <li
              key={step.key}
              className="rounded-[12px] border border-[color:color-mix(in_oklab,var(--t3)_32%,var(--s3))] bg-[color:var(--s2)]/35 px-3.5 py-3"
            >
              <div className="mb-2 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[color:var(--t1)]">{step.label}</p>
                  <p className="mt-0.5 text-[11px] tabular-nums text-[color:var(--t2)]">
                    {step.count.toLocaleString()} sessions
                    {step.dropPct != null && step.dropPct > 0 ? (
                      <span className="text-[color:var(--a)]"> · −{step.dropPct}% from prior</span>
                    ) : prev ? (
                      <span> · held from prior</span>
                    ) : null}
                  </p>
                </div>
                <span
                  className={cn(
                    'shrink-0 text-[18px] font-semibold tabular-nums tracking-[-0.03em]',
                    step.reachPct < 50
                      ? 'text-[color:var(--a)]'
                      : step.reachPct < 75
                        ? 'text-[color:var(--t1)]'
                        : 'text-[color:var(--g)]',
                  )}
                >
                  {step.reachPct}%
                </span>
              </div>
              <ProgressBar
                value={step.reachPct}
                tone={step.reachPct < 50 ? 'amber' : step.reachPct < 75 ? 'info' : 'green'}
                size="sm"
              />
            </li>
          );
        })}
      </ol>

      <div className="mt-4 flex flex-wrap gap-2 border-t border-[color:color-mix(in_oklab,var(--t3)_32%,var(--s3))] pt-3">
        <AdminPill tone={inProgress > 0 ? 'amber' : 'neutral'}>
          {inProgress > 0 ? `${inProgress} in progress` : 'None in progress'}
        </AdminPill>
        <AdminPill tone={abandoned > 0 ? 'amber' : 'neutral'}>
          {abandoned > 0 ? `${abandoned} abandoned` : `0 abandoned`}
        </AdminPill>
        <AdminPill tone={dropped > 0 ? 'red' : 'neutral'}>
          {dropped > 0
            ? `${dropped} dropped${droppedRatePct != null ? ` · ${droppedRatePct}%` : ''}`
            : ADMIN_EMPTY === 'None'
              ? '0 dropped'
              : '0 dropped'}
        </AdminPill>
      </div>
    </AdminSurfacePanel>
  );
}
