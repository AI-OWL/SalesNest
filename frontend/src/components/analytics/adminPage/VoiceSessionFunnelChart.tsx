'use client';

import { useMemo } from 'react';
import { EmptyPanel } from '@/components/analytics/analyticsUi';
import { FunnelBars } from '@/components/analytics/ui/FunnelBars';
import {
  ADMIN_EMPTY,
  AdminPill,
  AdminSurfacePanel,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import type { VoiceFunnelStep } from '@/lib/analytics/voiceAnalyticsDerived';
import { Filter } from 'lucide-react';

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
        iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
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
      <FunnelBars
        steps={steps.map((step) => ({
          label: step.label,
          count: step.count,
          pct: step.reachPct,
        }))}
        emptyTitle="No practice yet"
        emptyHint="When reps start voice or text training, this funnel fills."
      />

      <div className="mt-4 flex flex-wrap gap-2 border-t border-[color:var(--line2)] pt-3">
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
